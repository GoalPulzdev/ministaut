-- FORSLAG, IKKE ANVENDT. Kø for varsler, slik at et varsel først er ferdig når det er levert.
-- plan: finner nye varsler og flytter merket for siste måling, i én transaksjon.
-- claim: låner ut varsler som skal sendes. result: noterer hva leverandøren svarte.
-- Et varsel kan i sjeldne tilfeller sendes to ganger (krasj etter sending). Nettleseren slår dem sammen på «tag».
begin;

create table public.ministaut_push_outbox (
  id bigint generated always as identity primary key,
  subscription_id uuid not null references public.ministaut_push_subscriptions (id) on delete cascade,
  dedupe_key text not null unique,
  payload jsonb not null,
  status text not null default 'waiting' check (status in ('waiting', 'sent', 'failed')),
  attempts int not null default 0,
  last_status int,
  next_attempt_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index ministaut_push_outbox_due on public.ministaut_push_outbox (next_attempt_at) where status = 'waiting';
create index ministaut_push_outbox_subscription on public.ministaut_push_outbox (subscription_id);
alter table public.ministaut_push_outbox enable row level security;
revoke all on public.ministaut_push_outbox from public, anon, authenticated;
grant all on public.ministaut_push_outbox to service_role;

create function public.ministaut_push_plan(p_site text) returns int
language plpgsql security invoker set search_path = '' as $$
declare
  v record; v_match record; v_last record; v_base record; v_base_id uuid;
  v_url text; v_up int; v_added int; v_total int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('ministaut_push_plan'));
  delete from public.ministaut_push_outbox where status <> 'waiting' and created_at < now() - interval '30 days';

  for v in select distinct match_id, venue_id from public.ministaut_push_subscriptions loop
    select x.* into v_match from (
      select title, kickoff_at, event_key, is_published from public.ministaut_matches where id = v.match_id
      union all
      select title, kickoff_at, event_key, is_published from public.ministaut_koteng_matches where id = v.match_id) x;
    -- Slettet eller spilt. Et arrangement uten avspark er ikke spilt og beholder varslene.
    if not found or v_match.kickoff_at <= now() then
      delete from public.ministaut_push_subscriptions where match_id = v.match_id;
      delete from public.ministaut_push_state where match_id = v.match_id;
      continue;
    end if;
    -- Skjult arrangement: ingen varsler, heller ikke de som venter.
    if not v_match.is_published then
      delete from public.ministaut_push_outbox o using public.ministaut_push_subscriptions s
        where s.id = o.subscription_id and s.match_id = v.match_id and o.status = 'waiting';
      continue;
    end if;

    select last_scan_id into v_base_id from public.ministaut_push_state where match_id = v.match_id;
    select x.* into v_last from (
      select id, observed_at, available_seated, locked_fields from public.ministaut_scans
        where match_id = v.match_id and reading_status = 'accepted'
      union all
      select id, observed_at, available_seated, locked_fields from public.ministaut_koteng_scans
        where match_id = v.match_id and reading_status in ('observed', 'accepted')) x
      order by x.observed_at desc, x.id desc limit 1;
    if not found or v_last.id = v_base_id then continue; end if;
    -- En måling som kommer sent inn er ikke «nå». Neste ferske måling sammenlignes med den som ble behandlet sist.
    if v_last.observed_at < now() - interval '3 hours' then
      insert into public.ministaut_push_state (match_id, venue_id, last_scan_id)
      values (v.match_id, v.venue_id, v_last.id) on conflict (match_id) do nothing;
      continue;
    end if;

    -- Sammenlign med målingen som ble behandlet sist, ellers med den forrige.
    select x.* into v_base from (
      select id, observed_at, available_seated, locked_fields from public.ministaut_scans
        where match_id = v.match_id and reading_status = 'accepted'
      union all
      select id, observed_at, available_seated, locked_fields from public.ministaut_koteng_scans
        where match_id = v.match_id and reading_status in ('observed', 'accepted')) x
      where x.id <> v_last.id order by (x.id = v_base_id) desc nulls last, x.observed_at desc, x.id desc limit 1;
    v_url := p_site || '?kamp=' || v_match.event_key;

    v_up := v_last.available_seated - v_base.available_seated;
    if v_up >= 20 and array(select unnest(v_last.locked_fields) order by 1)
                    = array(select unnest(v_base.locked_fields) order by 1) then
      insert into public.ministaut_push_outbox (subscription_id, dedupe_key, expires_at, payload)
      select s.id, 'release:' || s.id || ':' || v_last.id,
        least(now() + interval '3 hours', coalesce(v_match.kickoff_at, 'infinity')),
        jsonb_build_object('title', 'Flere ledige: ' || v_match.title,
          'body', replace(to_char(v_up, 'FM999,999'), ',', ' ') || ' flere ledige sitteplasser enn ved forrige måling. Nå '
            || replace(to_char(v_last.available_seated, 'FM999,999'), ',', ' ') || ' ledige.',
          'url', v_url, 'tag', 'release-' || v.match_id)
      from public.ministaut_push_subscriptions s
      where s.match_id = v.match_id and s.kind = 'release'
        and (s.last_notified_at is null or s.last_notified_at < now() - interval '2 hours')
        and not exists (select 1 from public.ministaut_push_outbox o where o.subscription_id = s.id and o.status = 'waiting')
      on conflict (dedupe_key) do nothing;
      get diagnostics v_added = row_count;
      v_total := v_total + v_added;
    end if;

    -- Feltvarsel: feltet var over grensen sist og er på eller under den nå.
    insert into public.ministaut_push_outbox (subscription_id, dedupe_key, expires_at, payload)
    select s.id, 'section:' || s.id,
      coalesce(v_match.kickoff_at, now() + interval '1 day'),
      jsonb_build_object(
        'title', f.name || ': ' || f.free || ' ledige igjen',
        'body', v_match.title || '. Feltet har nå ' || f.free || ' ledige sitteplasser.',
        'url', v_url, 'tag', 'field-' || v.match_id || '-' || s.section_code)
    from public.ministaut_push_subscriptions s
    cross join lateral (
      select m.free, case when s.section_code = 'VIP' then 'VIP'
        when s.section_code like 'FELT-%' then 'Felt ' || substr(s.section_code, 6)
        else 'Felt ' || s.section_code end as name
      from (select scan_id, section_code, free from public.ministaut_section_measurements
            union all
            select scan_id, section_code, free from public.ministaut_koteng_section_measurements) m
      where m.scan_id = v_last.id and m.section_code = s.section_code) f
    where s.match_id = v.match_id and s.kind = 'section' and f.free <= s.threshold
      and not exists (
        select 1 from (select scan_id, section_code, free from public.ministaut_section_measurements
                       union all
                       select scan_id, section_code, free from public.ministaut_koteng_section_measurements) b
        where b.scan_id = v_base.id and b.section_code = s.section_code and b.free <= s.threshold)
    on conflict (dedupe_key) do nothing;
    get diagnostics v_added = row_count;
    v_total := v_total + v_added;

    insert into public.ministaut_push_state (match_id, venue_id, last_scan_id, checked_at)
    values (v.match_id, v.venue_id, v_last.id, now())
    on conflict (match_id) do update set last_scan_id = excluded.last_scan_id, checked_at = excluded.checked_at;
  end loop;
  return v_total;
end $$;

create function public.ministaut_push_claim(p_limit int)
returns table (id bigint, endpoint text, p256dh text, auth text, payload jsonb, ttl int)
language plpgsql security invoker set search_path = '' as $$
begin
  update public.ministaut_push_outbox o set status = 'failed'
    where o.status = 'waiting' and o.next_attempt_at <= now() and (o.expires_at <= now() or o.attempts >= 8);
  -- Lånet varer til neste forsøk: 5, 10, 20, 40 og deretter 60 minutter.
  return query
  update public.ministaut_push_outbox o
    set attempts = o.attempts + 1,
        next_attempt_at = now() + least(60, 5 * 2 ^ least(o.attempts, 4)) * interval '1 minute'
  from public.ministaut_push_subscriptions s
  where s.id = o.subscription_id and o.id in (
    select w.id from public.ministaut_push_outbox w
    where w.status = 'waiting' and w.next_attempt_at <= now()
    order by w.created_at, w.id limit p_limit for update skip locked)
  returning o.id, s.endpoint, s.p256dh, s.auth, o.payload,
    greatest(60, least(86400, extract(epoch from o.expires_at - now())))::int;
end $$;

-- p_status: svaret fra leverandøren, 0 ved nettverksfeil.
create function public.ministaut_push_result(p_id bigint, p_status int) returns void
language plpgsql security invoker set search_path = '' as $$
declare v_sub uuid;
begin
  update public.ministaut_push_outbox set last_status = p_status,
      status = case when p_status between 200 and 299 then 'sent'
                    when p_status in (400, 413) then 'failed' else status end,
      sent_at = case when p_status between 200 and 299 then now() end
    where id = p_id returning subscription_id into v_sub;
  if p_status between 200 and 299 then
    -- Feltvarsler gjelder én gang. Varsler om nye billetter fortsetter.
    delete from public.ministaut_push_subscriptions where id = v_sub and kind = 'section';
    update public.ministaut_push_subscriptions set last_notified_at = now() where id = v_sub;
  elsif p_status in (404, 410) then
    delete from public.ministaut_push_subscriptions
      where endpoint = (select endpoint from public.ministaut_push_subscriptions where id = v_sub);
  end if;
end $$;

revoke all on function public.ministaut_push_plan(text), public.ministaut_push_claim(int),
  public.ministaut_push_result(bigint, int) from public, anon, authenticated;
grant execute on function public.ministaut_push_plan(text), public.ministaut_push_claim(int),
  public.ministaut_push_result(bigint, int) to service_role;
commit;
