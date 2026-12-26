-- FORSLAG, IKKE ANVENDT. Fjerner bare det 0001_datakontrakt.sql la til. Målinger og eksisterende kolonner røres ikke.
begin;
set local lock_timeout = '5s';
drop table public.ministaut_quality_flags;
alter table public.ministaut_sections drop column sale_state;
alter table public.ministaut_scans drop column profile_version;
alter table public.ministaut_koteng_scans drop column profile_version;
alter table public.ministaut_matches
  drop column event_type, drop column expected_interval_minutes, drop column availability_basis, drop column monitoring_ended_at;
alter table public.ministaut_koteng_matches
  drop column event_type, drop column expected_interval_minutes, drop column availability_basis, drop column monitoring_ended_at;
commit;
