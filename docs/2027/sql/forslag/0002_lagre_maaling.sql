-- FORSLAG, IKKE ANVENDT. Lagrer kamp, måling og felt i én transaksjon.
-- Kalles bare av ministaut-ingest og ministaut-koteng-ingest (service_role).
-- Svar: saved | duplicate | repaired | conflict | unpublished. Alt annet er en feil, og da er ingenting lagret.
begin;

create function public.ministaut_save_scan(p jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_match uuid; v_scan uuid; v_old record; v_outcome text := 'saved'; v_n int; v_sum int;
  v_observed timestamptz := (p->>'observed_at')::timestamptz;
  v_available int := (p->>'available_seated')::int;
  v_locked text[] := array(select jsonb_array_elements_text(p->'locked_fields') order by 1);
begin
  insert into public.ministaut_matches (event_key, title, kickoff_at)
  values (p->>'event_key', p->>'title', (p->>'kickoff_at')::timestamptz)
  on conflict (event_key) do nothing;
  select id into strict v_match from public.ministaut_matches where event_key = p->>'event_key';

  insert into public.ministaut_scans
    (match_id, source_run_id, observed_at, available_seated, counted_sections, locked_fields)
  values (v_match, p->>'source_run_id', v_observed, v_available, jsonb_array_length(p->'sections'), v_locked)
  on conflict (match_id, source_run_id) do nothing returning id into v_scan;

  if v_scan is null then
    select id, observed_at, available_seated, locked_fields into strict v_old
      from public.ministaut_scans
      where match_id = v_match and source_run_id = p->>'source_run_id' for update;
    if v_old.observed_at <> v_observed or v_old.available_seated <> v_available
      or array(select unnest(v_old.locked_fields) order by 1) <> v_locked then
      return jsonb_build_object('outcome', 'conflict', 'scan_id', v_old.id);
    end if;
    if exists (select 1 from public.ministaut_section_measurements where scan_id = v_old.id) then
      return jsonb_build_object('scan_id', v_old.id, 'outcome', case when exists (
        select 1 from jsonb_to_recordset(p->'sections') s(section text, free int)
        full join (select section_code, free from public.ministaut_section_measurements where scan_id = v_old.id) m
          on m.section_code = s.section
        where m.free is distinct from s.free) then 'conflict' else 'duplicate' end);
    end if;
    v_scan := v_old.id;
    v_outcome := 'repaired';
  end if;

  insert into public.ministaut_section_measurements (scan_id, section_code, free, capacity)
  select v_scan, s.section, s.free, s.capacity
    from jsonb_to_recordset(p->'sections') s(section text, free int, capacity int);
  select count(*), sum(free) into v_n, v_sum
    from public.ministaut_section_measurements where scan_id = v_scan;
  if v_n + cardinality(v_locked) <> 60 or v_sum <> v_available then
    raise exception 'Ufullstendig måling: % felt, sum %', v_n, v_sum;
  end if;
  return jsonb_build_object('outcome', v_outcome, 'scan_id', v_scan);
end $$;

create function public.ministaut_save_koteng_scan(p jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_match uuid; v_scan uuid; v_old record; v_outcome text := 'saved'; v_n int; v_sum int;
  v_observed timestamptz := (p->>'observed_at')::timestamptz;
  v_available int := (p->>'available_seated')::int;
begin
  select id into v_match from public.ministaut_koteng_matches
    where event_key = p->>'event_key' and venue_id = 'koteng_arena' and team_category = 'women' and is_published;
  if v_match is null then return jsonb_build_object('outcome', 'unpublished'); end if;

  insert into public.ministaut_koteng_scans
    (match_id, source_run_id, observed_at, available_seated, counted_sections, locked_fields,
     reading_status, standing_status, ticket_category, ticket_category_verified, inventory_verified)
  values (v_match, p->>'source_run_id', v_observed, v_available, jsonb_array_length(p->'sections'), '{}',
     'observed', 'unknown', left(coalesce(nullif(p->>'ticket_category', ''), 'ukjent'), 60), false, false)
  on conflict (match_id, source_run_id) do nothing returning id into v_scan;

  if v_scan is null then
    select id, observed_at, available_seated into strict v_old from public.ministaut_koteng_scans
      where match_id = v_match and source_run_id = p->>'source_run_id' for update;
    if v_old.observed_at <> v_observed or v_old.available_seated <> v_available then
      return jsonb_build_object('outcome', 'conflict', 'scan_id', v_old.id);
    end if;
    if exists (select 1 from public.ministaut_koteng_section_measurements where scan_id = v_old.id) then
      return jsonb_build_object('scan_id', v_old.id, 'outcome', case when exists (
        select 1 from jsonb_to_recordset(p->'sections') s(section text, free int)
        full join (select section_code, free from public.ministaut_koteng_section_measurements where scan_id = v_old.id) m
          on m.section_code = s.section
        where m.free is distinct from s.free) then 'conflict' else 'duplicate' end);
    end if;
    v_scan := v_old.id;
    v_outcome := 'repaired';
  end if;

  insert into public.ministaut_koteng_section_measurements (scan_id, section_code, free, capacity)
  select v_scan, s.section, s.free, s.capacity
    from jsonb_to_recordset(p->'sections') s(section text, free int, capacity int);
  select count(*), sum(free) into v_n, v_sum
    from public.ministaut_koteng_section_measurements where scan_id = v_scan;
  if v_n <> 6 or v_sum <> v_available then
    raise exception 'Ufullstendig måling: % felt, sum %', v_n, v_sum;
  end if;
  return jsonb_build_object('outcome', v_outcome, 'scan_id', v_scan);
end $$;

revoke all on function public.ministaut_save_scan(jsonb), public.ministaut_save_koteng_scan(jsonb)
  from public, anon, authenticated;
grant execute on function public.ministaut_save_scan(jsonb), public.ministaut_save_koteng_scan(jsonb)
  to service_role;
commit;
