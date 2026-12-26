-- FORSLAG, IKKE ANVENDT. Ministaut 2027, datakontrakt v1.
-- Bare tillegg: ingen kolonne fjernes, ingen måling endres, ingen eksisterende verdi får ny betydning.
-- Krever eksplisitt godkjenning fra Tom før kjøring i GoalPulz Sql. Tilbakeføring: 0001_datakontrakt_rollback.sql.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- 1. Arrangementer: type, forventet intervall, salgsomfang og eksplisitt avslutning.
alter table public.ministaut_matches
  add column event_type text not null default 'unknown' check (event_type in ('match', 'season_pass', 'unknown')),
  add column expected_interval_minutes integer check (expected_interval_minutes between 10 and 1440),
  add column availability_basis text not null default 'unknown' check (availability_basis in ('ordinary', 'partly_reserved', 'unknown')),
  add column monitoring_ended_at timestamptz;
alter table public.ministaut_koteng_matches
  add column event_type text not null default 'unknown' check (event_type in ('match', 'season_pass', 'unknown')),
  add column expected_interval_minutes integer check (expected_interval_minutes between 10 and 1440),
  add column availability_basis text not null default 'unknown' check (availability_basis in ('ordinary', 'partly_reserved', 'unknown')),
  add column monitoring_ended_at timestamptz;

comment on column public.ministaut_matches.availability_basis is
  'ordinary: kan brukes som historisk referanse. partly_reserved: mange plasser holdt av, bare egen historikk. unknown: ikke avklart.';
comment on column public.ministaut_matches.expected_interval_minutes is
  'Forventet tid mellom målinger. Styrer «utdatert» og hull. NULL = 60.';

-- 2. Målinger: profilversjon for nye målinger. Gamle forblir NULL (ukjent).
alter table public.ministaut_scans add column profile_version text check (length(profile_version) between 3 and 80);
alter table public.ministaut_koteng_scans add column profile_version text check (length(profile_version) between 3 and 80);

-- 3. Felt som aldri er til salg, og felt som bare noen ganger er det (RB kan være bortefelt i populære kamper).
--    locked_fields brukes ikke til dette: den inngår i kravet om 60 felt og leses av MatchScore.
alter table public.ministaut_sections
  add column sale_state text not null default 'sellable' check (sale_state in ('sellable', 'conditional', 'never_on_sale'));
grant select (sale_state) on public.ministaut_sections to anon, authenticated;

-- 4. Kvalitetsflagg. Merker perioder i historikken, endrer aldri tall.
create table public.ministaut_quality_flags (
  id bigint generated always as identity primary key,
  venue_id text not null check (venue_id in ('lerkendal', 'koteng_arena')),
  match_id uuid not null,
  flag text not null check (flag in ('section_opened', 'section_closed', 'temporary_dip', 'no_section_detail', 'never_on_sale_reading')),
  section_code text not null default '',
  from_at timestamptz not null,
  to_at timestamptz not null,
  seats integer,
  note text check (length(note) <= 300),
  created_at timestamptz not null default now(),
  check (to_at >= from_at),
  unique (venue_id, match_id, flag, section_code, from_at)
);
create index ministaut_quality_flags_match_idx on public.ministaut_quality_flags (match_id, from_at);
alter table public.ministaut_quality_flags enable row level security;
revoke all on public.ministaut_quality_flags from anon, authenticated;
grant select (venue_id, match_id, flag, section_code, from_at, to_at, seats) on public.ministaut_quality_flags to anon, authenticated;
create policy ministaut_public_quality_flags_read on public.ministaut_quality_flags for select to anon, authenticated
  using (exists (select 1 from public.ministaut_matches m where m.id = match_id and m.is_published)
      or exists (select 1 from public.ministaut_koteng_matches k where k.id = match_id and k.is_published));

-- 5. Metadata for de åtte kjente arrangementene.
update public.ministaut_matches set event_type = 'match', expected_interval_minutes = 60, availability_basis = 'ordinary'
 where event_key in ('6a9a7c2b15599587216e21f3', '6a9a7e3f3f93920b289b0675', '6a9a7ec21559958721719e28');      -- Start, Molde, KFUM
update public.ministaut_matches set event_type = 'match', expected_interval_minutes = 60, availability_basis = 'partly_reserved'
 where event_key = '6aba3ddccf4ae97aa75a048c';                                                                   -- HamKam
update public.ministaut_matches set event_type = 'season_pass', expected_interval_minutes = 720
 where event_key = '6abe50bcd9ce93f30ac496ee';                                                                   -- Sesongkort Lerkendal 2027
update public.ministaut_koteng_matches set event_type = 'match', expected_interval_minutes = 60
 where event_key in ('6ac390963b28cba4d656278f', '6aaceecebfe408c38e1712dd');                                    -- Brøndby, Røa
update public.ministaut_koteng_matches set event_type = 'season_pass', expected_interval_minutes = 720
 where event_key = '6acc9e4a3549bc0f9595cfb4';                                                                   -- Sesongkort Koteng 2027
update public.ministaut_sections set sale_state = 'never_on_sale'
 where section_code in ('A', 'B', 'C', 'D', 'E', 'F', 'G', 'PRESSE');
update public.ministaut_sections set sale_state = 'conditional' where section_code = 'RB';

-- 6. De viktigste flaggene fra auditen. Full liste: docs/2027/data/avviksliste.csv.
insert into public.ministaut_quality_flags (venue_id, match_id, flag, section_code, from_at, to_at, seats, note)
select 'lerkendal', m.id, f.flag, f.section_code, f.from_at::timestamptz, f.to_at::timestamptz, f.seats, f.note
  from (values
    ('6a9a7ec21559958721719e28', 'section_closed', 'TB', '2026-11-30T10:00:05Z', '2026-11-30T11:00:30Z', 287, 'Hele feltet gikk ut på én time og kom ikke tilbake.'),
    ('6a9a7ec21559958721719e28', 'temporary_dip', 'J', '2026-11-13T06:50:34Z', '2026-11-13T08:51:25Z', 50, 'Falt 50 og kom tilbake timen etter.'),
    ('6a9a7e3f3f93920b289b0675', 'section_opened', 'RB', '2026-11-23T10:48:47Z', '2026-11-23T11:49:12Z', 216, 'Felt som ikke hadde vist ledighet før.'),
    ('6a9a7e3f3f93920b289b0675', 'never_on_sale_reading', 'D', '2026-11-16T09:31:04Z', '2026-11-16T11:31:51Z', 2, 'To ledige i én måling i et felt som ikke er til salg.')
  ) f(event_key, flag, section_code, from_at, to_at, seats, note)
  join public.ministaut_matches m on m.event_key = f.event_key;
insert into public.ministaut_quality_flags (venue_id, match_id, flag, from_at, to_at, note)
select 'koteng_arena', s.match_id, 'no_section_detail', s.observed_at, s.observed_at, 'Målingen mangler feltdetaljer.'
  from public.ministaut_koteng_scans s
 where not exists (select 1 from public.ministaut_koteng_section_measurements d where d.scan_id = s.id);

-- 7. Kontroll: stopp og rull tilbake hvis noe ikke er som forventet.
do $$
begin
  if (select count(*) from public.ministaut_matches where event_type <> 'unknown') <> 5 then raise exception 'Uventet antall Lerkendal-arrangementer'; end if;
  if (select count(*) from public.ministaut_koteng_matches where event_type <> 'unknown') <> 3 then raise exception 'Uventet antall Koteng-arrangementer'; end if;
  if (select sum(capacity) from public.ministaut_sections where sale_state = 'never_on_sale') <> 623 then raise exception 'Uventet kapasitet utenfor salg'; end if;
  if (select sum(capacity) from public.ministaut_sections where sale_state = 'sellable') <> 17862 then raise exception 'Uventet kapasitet i vanlig salg'; end if;
  if (select count(*) from public.ministaut_quality_flags) <> 5 then raise exception 'Uventet antall flagg'; end if;
end $$;
commit;
