-- Kopi av tabellene i produksjon (struktur, tilganger og feltkart), uten kamper og målinger.
-- Brukes bare av testene her. Kilden er produksjonsskjemaet slik det var 26.12.2026.
create role service_role nologin bypassrls;
create role anon nologin;
create role authenticated nologin;
create role matchscore_read_owner nologin;
grant usage on schema public to anon,authenticated,matchscore_read_owner;
create table ministaut_sections(section_code text primary key,capacity int not null check(capacity>0),created_at timestamptz not null default now(),entrance text);
create table ministaut_matches(id uuid primary key default gen_random_uuid(),event_key text not null unique check(length(event_key) between 8 and 100),title text not null check(char_length(title) between 3 and 120),kickoff_at timestamptz,total_capacity int not null default 21423 check(total_capacity=21423),is_published boolean not null default true,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create table ministaut_scans(id uuid primary key default gen_random_uuid(),match_id uuid not null references ministaut_matches(id) on delete cascade,source_run_id text not null check(length(source_run_id) between 5 and 160),observed_at timestamptz not null,received_at timestamptz not null default now(),available_seated int not null check(available_seated between 0 and 19015),estimated_unavailable int generated always as (21423-available_seated) stored,counted_sections int not null check(counted_sections between 58 and 60),locked_fields text[] not null default '{}',reading_status text not null default 'accepted' check(reading_status in('accepted','rejected')),standing_status text not null default 'unknown',check(counted_sections+coalesce(array_length(locked_fields,1),0)=60),unique(match_id,source_run_id));
create table ministaut_section_measurements(scan_id uuid not null references ministaut_scans(id) on delete cascade,section_code text not null references ministaut_sections(section_code),free int not null check(free>=0),capacity int not null check(capacity>0),primary key(scan_id,section_code));
create table ministaut_koteng_sections(section_code text primary key,capacity int not null,unique(section_code,capacity));
create table ministaut_koteng_matches(id uuid primary key default gen_random_uuid(),event_key text not null unique,title text not null,kickoff_at timestamptz,venue_id text not null default 'koteng_arena',team_category text not null default 'women',total_capacity int not null default 601,is_published boolean not null default false,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create table ministaut_koteng_scans(id uuid primary key default gen_random_uuid(),match_id uuid not null references ministaut_koteng_matches(id) on delete cascade,source_run_id text not null,observed_at timestamptz not null,received_at timestamptz not null default now(),available_seated int not null,counted_sections int not null check(counted_sections=6),locked_fields text[] not null default '{}',reading_status text not null default 'pending',standing_status text not null default 'unknown',ticket_category text not null default 'ukjent',ticket_category_verified boolean not null default false,inventory_verified boolean not null default false,approval_note text,unique(match_id,source_run_id));
create table ministaut_koteng_section_measurements(scan_id uuid not null references ministaut_koteng_scans(id) on delete cascade,section_code text not null,free int not null,capacity int not null,primary key(scan_id,section_code),foreign key(section_code,capacity) references ministaut_koteng_sections(section_code,capacity),check(free<=capacity));
do $$ declare t text; begin foreach t in array array['ministaut_sections','ministaut_matches','ministaut_scans','ministaut_section_measurements','ministaut_koteng_sections','ministaut_koteng_matches','ministaut_koteng_scans','ministaut_koteng_section_measurements'] loop execute format('alter table %I enable row level security',t); if t<>'ministaut_sections' then execute format('grant select on %I to anon,authenticated',t); end if; end loop; end $$;
grant select(section_code,capacity,entrance) on ministaut_sections to anon,authenticated;
grant select(section_code,entrance) on ministaut_sections to matchscore_read_owner;
grant select(id,event_key,is_published,kickoff_at) on ministaut_matches to matchscore_read_owner;
grant select(match_id,observed_at,available_seated,counted_sections,locked_fields,reading_status) on ministaut_scans to matchscore_read_owner;
create policy a on ministaut_sections for select to anon,authenticated using(true);
create policy b on ministaut_sections for select to matchscore_read_owner using(true);
create policy a on ministaut_matches for select to anon,authenticated using(is_published);
create policy b on ministaut_matches for select to matchscore_read_owner using(is_published);
create policy a on ministaut_scans for select to anon,authenticated using(reading_status='accepted' and exists(select 1 from ministaut_matches m where m.id=match_id and m.is_published));
create policy b on ministaut_scans for select to matchscore_read_owner using(reading_status='accepted');
create policy a on ministaut_section_measurements for select to anon,authenticated using(exists(select 1 from ministaut_scans s join ministaut_matches m on m.id=s.match_id where s.id=scan_id and s.reading_status='accepted' and m.is_published));
create policy a on ministaut_koteng_sections for select to anon,authenticated using(true);
create policy a on ministaut_koteng_matches for select to anon,authenticated using(is_published);
create policy a on ministaut_koteng_scans for select to anon,authenticated using(reading_status in('observed','accepted') and exists(select 1 from ministaut_koteng_matches m where m.id=match_id and m.is_published));
create policy a on ministaut_koteng_section_measurements for select to anon,authenticated using(exists(select 1 from ministaut_koteng_scans s join ministaut_koteng_matches m on m.id=s.match_id where s.id=scan_id and s.reading_status in('observed','accepted') and m.is_published));
insert into ministaut_sections(section_code,capacity,entrance) values
('A',94,'5'),
('AA',216,'2 og 6'),
('AB',270,'1'),
('B',55,'5'),
('BA',501,'2 og 6'),
('BB',291,'1'),
('C',60,'5'),
('CA',566,'2 og 6'),
('CB',248,'1 og 7'),
('D',52,'5'),
('DA',320,'3'),
('DB',206,'1 og 7'),
('E',60,'5'),
('EA',567,'2 og 6'),
('EB',237,'7'),
('F',55,'5'),
('FA',501,'2 og 6'),
('FB',304,'7'),
('G',94,'5'),
('GA',217,'2 og 6'),
('GB',269,'7'),
('HB',320,'8 og 11'),
('I',75,'13'),
('IB',295,'8 og 11'),
('J',148,'13'),
('JB',192,'8 og 11'),
('K',75,'13'),
('KB',325,'8 og 11'),
('LB',338,'8 og 11'),
('MA',400,'15'),
('MB',396,'14'),
('N',98,'16'),
('NA',381,'15'),
('NB',558,'14'),
('O',156,'16'),
('OA',912,'15 og 17'),
('OB',420,'14'),
('P',209,'16'),
('PA',998,'15 og 17'),
('PB',420,'14'),
('PRESSE',153,null),
('Q',82,'16'),
('QA',912,'15 og 17'),
('QB',420,'14'),
('RA',380,'17'),
('RB',530,'18'),
('SA',401,'17'),
('TA',357,'21 og 22'),
('TB',287,'24'),
('U',66,'23'),
('UA',591,'21 og 22'),
('UB',397,'24'),
('V',148,'23'),
('VA',472,'21 og 22'),
('VB',211,'24'),
('W',75,'23'),
('WA',594,'21 og 22'),
('WB',399,'24'),
('XA',354,'21 og 22'),
('XB',287,'24');
insert into ministaut_koteng_sections(section_code,capacity) values
('FELT-1',49),
('FELT-2',160),
('FELT-3',120),
('FELT-4',152),
('FELT-5',49),
('VIP',71);
create table if not exists ministaut_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null check (length(endpoint) between 20 and 800),
  p256dh text not null,
  auth text not null,
  match_id uuid not null,
  venue_id text not null check (venue_id in ('lerkendal', 'koteng_arena')),
  kind text not null check (kind in ('release', 'section')),
  -- '' for release alerts, so the unique key below also covers them.
  section_code text not null default '' check (length(section_code) <= 12),
  threshold integer check (threshold between 1 and 500),
  created_at timestamptz not null default now(),
  last_notified_at timestamptz,
  unique (endpoint, match_id, kind, section_code)
);
create index if not exists ministaut_push_subscriptions_match on ministaut_push_subscriptions (match_id);
alter table ministaut_push_subscriptions enable row level security;

-- Last scan the notifier has handled per match, so each scan triggers alerts once.
create table if not exists ministaut_push_state (
  match_id uuid primary key,
  venue_id text not null,
  last_scan_id uuid not null,
  checked_at timestamptz not null default now()
);
alter table ministaut_push_state enable row level security;

grant all on all tables in schema public to service_role;
grant usage on schema public to service_role;
