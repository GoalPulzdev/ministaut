-- Ministaut 2027, fase 1: lesespørringer til dataauditen (GoalPulz Sql).
-- Bare lesing: hver bolk går i en READ ONLY-transaksjon med tidsgrense og rulles tilbake.
-- Ingen spørring leser tokenhash, push-endepunkt eller push-nøkler.
-- Alle er kjørt 26.12.2026 i denne eller tilsvarende form. Resultater: 01-dataaudit-forberedelse.md.

-- Q1. Skjema, RLS og størrelse
begin transaction read only; set local statement_timeout = '15s';
select c.relname, c.relrowsecurity as rls, pg_size_pretty(pg_total_relation_size(c.oid)) as size,
       (select string_agg(a.attname || ':' || format_type(a.atttypid, a.atttypmod), ', ' order by a.attnum)
          from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped) as cols
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relname like 'ministaut%' and c.relkind in ('r', 'v', 'm')
 order by 1;
rollback;

-- Q2. Policies og kolonnerettigheter for nettleserrollene
begin transaction read only; set local statement_timeout = '15s';
select tablename, policyname, roles, cmd, qual from pg_policies where tablename like 'ministaut%' order by 1, 2;
select table_name, grantee, privilege_type, string_agg(column_name, ',' order by column_name) as cols
  from information_schema.column_privileges
 where table_name like 'ministaut%' and grantee in ('anon', 'authenticated')
 group by 1, 2, 3 order by 1, 2;
rollback;

-- Q3. Det en vanlig nettleser (anon) faktisk ser
begin transaction read only; set local role anon; set local statement_timeout = '15s';
select (select count(*) from ministaut_matches) as lerkendal_arr,
       (select count(*) from ministaut_scans) as lerkendal_scans,
       (select count(entrance) from ministaut_sections) as felt_med_inngang,
       (select count(*) from ministaut_koteng_matches) as koteng_arr,
       (select count(*) from ministaut_koteng_scans) as koteng_scans,
       has_table_privilege('anon', 'ministaut_push_subscriptions', 'select') as kan_lese_push,
       has_table_privilege('anon', 'ministaut_scanner_tokens', 'select') as kan_lese_token;
rollback;

-- Q4. Per arrangement: dekning, spenn, status
begin transaction read only; set local statement_timeout = '20s';
with s as (
  select 'lerkendal' as arena, m.id, m.event_key, m.title, m.kickoff_at, s.observed_at, s.available_seated, s.reading_status
    from ministaut_matches m left join ministaut_scans s on s.match_id = m.id
  union all
  select 'koteng', m.id, m.event_key, m.title, m.kickoff_at, s.observed_at, s.available_seated, s.reading_status
    from ministaut_koteng_matches m left join ministaut_koteng_scans s on s.match_id = m.id
)
select arena, event_key, title, kickoff_at,
       case when kickoff_at is not null then 'match'
            when title ilike 'sesongkort%' then 'season_pass (kun tittel)' else 'unknown' end as type_forslag,
       count(observed_at) as scans, string_agg(distinct reading_status, ',') as status,
       min(observed_at) as forste, max(observed_at) as siste, min(available_seated) as min_ledig, max(available_seated) as maks_ledig
  from s group by arena, id, event_key, title, kickoff_at order by arena, kickoff_at nulls last;
rollback;

-- Q5. Opphold, økninger, duplikate tidspunkt og målinger etter avspark
begin transaction read only; set local statement_timeout = '20s';
with s as (
  select m.title, m.kickoff_at, s.match_id, s.id, s.observed_at, s.received_at, s.available_seated
    from ministaut_scans s join ministaut_matches m on m.id = s.match_id
  union all
  select m.title, m.kickoff_at, s.match_id, s.id, s.observed_at, s.received_at, s.available_seated
    from ministaut_koteng_scans s join ministaut_koteng_matches m on m.id = s.match_id
), g as (
  select *, observed_at - lag(observed_at) over w as gap, available_seated - lag(available_seated) over w as d
    from s window w as (partition by match_id order by observed_at, id)
)
select title, count(*) as n,
       round((percentile_cont(0.5) within group (order by extract(epoch from gap) / 60))::numeric, 1) as median_min,
       count(*) filter (where gap > interval '95 min') as over_95min,
       count(*) filter (where gap > interval '12 hours') as over_12t,
       max(gap) as lengste, count(*) filter (where d > 0) as okninger, coalesce(sum(d) filter (where d > 0), 0) as sum_okt,
       count(*) - count(distinct observed_at) as like_tidspunkt,
       count(*) filter (where observed_at > kickoff_at) as etter_avspark,
       count(*) filter (where observed_at > received_at) as fram_i_tid
  from g group by title order by title;
rollback;

-- Q6. Integritet: måling mot feltdetaljer
begin transaction read only; set local statement_timeout = '30s';
select m.title, count(*) as scans,
       count(*) filter (where q.n is null) as uten_detaljer,
       count(*) filter (where q.n <> s.counted_sections) as feil_antall,
       count(*) filter (where q.f <> s.available_seated) as feil_sum,
       count(*) filter (where q.c <> 19015) as avvik_kapasitet
  from ministaut_scans s join ministaut_matches m on m.id = s.match_id
  left join (select scan_id, count(*) n, sum(free) f, sum(capacity) c from ministaut_section_measurements group by 1) q on q.scan_id = s.id
 group by 1
union all
select m.title, count(*), count(*) filter (where q.n is null), count(*) filter (where q.n <> s.counted_sections),
       count(*) filter (where q.f <> s.available_seated), count(*) filter (where q.c <> 601)
  from ministaut_koteng_scans s join ministaut_koteng_matches m on m.id = s.match_id
  left join (select scan_id, count(*) n, sum(free) f, sum(capacity) c from ministaut_koteng_section_measurements group by 1) q on q.scan_id = s.id
 group by 1;
rollback;

-- Q7. Felt som faktisk har vist ledighet, per arrangement (grunnlag for sammenlignbar scope)
begin transaction read only; set local statement_timeout = '30s';
with f as (
  select s.match_id, d.section_code, d.capacity, max(d.free) as maks
    from ministaut_scans s join ministaut_section_measurements d on d.scan_id = s.id
   group by 1, 2, 3
)
select m.title, count(*) filter (where maks > 0) as felt_med_ledighet, sum(capacity) filter (where maks > 0) as apen_kapasitet,
       count(*) filter (where maks = 0) as felt_alltid_0, sum(capacity) filter (where maks = 0) as kapasitet_alltid_0,
       string_agg(section_code, ',' order by section_code) filter (where maks = 0) as alltid_0
  from f join ministaut_matches m on m.id = f.match_id group by m.title order by m.title;
rollback;

-- Q8. Store felthopp (minst 60 seter mellom to målinger): frigivelse, sperring eller salg?
begin transaction read only; set local statement_timeout = '40s';
with d as (
  select m.title, s.observed_at, x.section_code, x.free,
         x.free - lag(x.free) over (partition by s.match_id, x.section_code order by s.observed_at) as endring
    from ministaut_scans s join ministaut_matches m on m.id = s.match_id join ministaut_section_measurements x on x.scan_id = s.id
)
select * from d where abs(endring) >= 60 order by title, observed_at;
rollback;

-- Q9. Samme tid før avspark: nærmeste faktiske måling, ingen interpolasjon
begin transaction read only; set local statement_timeout = '20s';
with p(h) as (values (720), (336), (168), (72), (48), (24), (12), (6), (3), (1)),
s as (
  select m.title, m.kickoff_at, s.observed_at, s.available_seated
    from ministaut_scans s join ministaut_matches m on m.id = s.match_id where m.kickoff_at is not null
  union all
  select m.title, m.kickoff_at, s.observed_at, s.available_seated
    from ministaut_koteng_scans s join ministaut_koteng_matches m on m.id = s.match_id where m.kickoff_at is not null
), n as (
  select s.title, p.h, s.available_seated, extract(epoch from (s.kickoff_at - s.observed_at)) / 3600 - p.h as avvik_t,
         row_number() over (partition by s.title, p.h order by abs(extract(epoch from (s.kickoff_at - s.observed_at)) / 3600 - p.h)) as rn
    from s cross join p
)
select title, h as timer_for, available_seated, round(avvik_t::numeric, 2) as avvik_t,
       abs(avvik_t) <= greatest(0.6, least(h * 0.1, 3)) as innenfor_toleranse
  from n where rn = 1 order by title, h desc;
rollback;
