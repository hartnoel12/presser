-- Multi-provider support: allow ESPN leagues alongside Sleeper.
--
-- Strategy: keep `sleeper_connections` and `leagues.sleeper_league_id` in
-- place during transition. New `provider` + `provider_league_id` columns
-- take over as the canonical identifiers. `sleeper_league_id` becomes a
-- legacy alias populated only for provider='sleeper' rows.

alter table leagues
  add column if not exists provider text not null default 'sleeper'
    check (provider in ('sleeper', 'espn'));

alter table leagues
  add column if not exists provider_league_id text;

update leagues
  set provider_league_id = sleeper_league_id
  where provider_league_id is null
    and sleeper_league_id is not null;

-- ESPN account connections. Mirrors sleeper_connections but holds the
-- cookies required for ESPN's private-league API (SWID + espn_s2).
-- Both are session secrets — server-role reads only, never returned to
-- client code.
create table if not exists espn_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null unique,
  swid text not null,
  espn_s2 text not null,
  espn_user_id text,
  espn_display_name text,
  connected_at timestamptz not null default now()
);
alter table espn_connections enable row level security;
drop policy if exists "Users can manage own espn connections" on espn_connections;
create policy "Users can manage own espn connections" on espn_connections
  for all using (auth.uid() = user_id);

-- ESPN player metadata cache (shape-compatible with nfl_players_cache so
-- a single merged lookup feeds downstream analytics).
create table if not exists espn_players_cache (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Per-week projected fantasy points (ESPN's public kona_player_info is the
-- source). Used by roster-tips and — longer-term — could feed letter blocks.
-- Keyed `{season}:{week}`.
create table if not exists projections_cache (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
