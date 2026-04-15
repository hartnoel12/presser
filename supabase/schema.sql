-- The Presser — canonical schema. Run in Supabase SQL editor.

create extension if not exists citext;

-- Profiles (extends auth.users)
create table profiles (
  id uuid references auth.users on delete cascade primary key,
  email text not null,
  phone text,
  stripe_customer_id text,
  plan_tier text not null default 'free',
  unsubscribe_token uuid unique not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table profiles enable row level security;
create policy "Users can view own profile" on profiles for select using (auth.uid() = id);
create policy "Users can update own profile" on profiles for update using (auth.uid() = id);

-- Sleeper connections — one Sleeper account per Presser user.
-- The UNIQUE on user_id is what makes app-level upserts with
-- `onConflict: "user_id"` actually resolve (without it, upsert silently
-- fails the conflict check and no row lands).
create table sleeper_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null unique,
  sleeper_username text not null,
  sleeper_user_id text not null,
  avatar_url text,
  connected_at timestamptz not null default now()
);
alter table sleeper_connections enable row level security;
create policy "Users can manage own sleeper connections" on sleeper_connections
  for all using (auth.uid() = user_id);

-- ESPN connections — SWID + espn_s2 session cookies, required for
-- private-league access. Secrets: service-role reads only.
create table espn_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null unique,
  swid text not null,
  espn_s2 text not null,
  espn_user_id text,
  espn_display_name text,
  connected_at timestamptz not null default now()
);
alter table espn_connections enable row level security;
create policy "Users can manage own espn connections" on espn_connections
  for all using (auth.uid() = user_id);

-- Leagues. `provider` + `provider_league_id` are the canonical identifiers
-- for multi-provider support (Sleeper + ESPN). `sleeper_league_id` is
-- retained as a legacy alias and is populated for provider='sleeper' rows.
create table leagues (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null,
  type text not null check (type in ('fantasy', 'real_team')),
  provider text not null default 'sleeper' check (provider in ('sleeper', 'espn')),
  provider_league_id text,
  sleeper_league_id text,
  nfl_team text,
  league_name text not null,
  sport text not null default 'nfl',
  season text not null,
  roster_ids jsonb,
  personal_pulse_enabled boolean not null default true,
  league_letter_enabled boolean not null default false,
  league_letter_tone text default 'funny_savage',
  manager_nicknames jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table leagues enable row level security;
create policy "Users can manage own leagues" on leagues
  for all using (auth.uid() = user_id);

-- Notification preferences (split per newsletter type for granular unsubscribe)
create table notification_prefs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null unique,
  personal_pulse_email_enabled boolean not null default true,
  league_letter_email_enabled boolean not null default true,
  sms_enabled boolean not null default false,
  send_time text not null default '07:00',
  timezone text not null default 'America/New_York',
  digest_frequency text not null default 'daily'
);
alter table notification_prefs enable row level security;
create policy "Users can manage own notification prefs" on notification_prefs
  for all using (auth.uid() = user_id);

-- League invites (emails of leaguemates without Presser accounts)
create table league_invites (
  id uuid primary key default gen_random_uuid(),
  league_id uuid references leagues(id) on delete cascade not null,
  email citext not null,
  display_name text,
  invite_token uuid unique not null default gen_random_uuid(),
  opted_out boolean not null default false,
  opted_out_at timestamptz,
  added_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (league_id, email)
);
alter table league_invites enable row level security;
create policy "Owners manage own league invites" on league_invites
  for all using (
    exists (
      select 1 from leagues
      where leagues.id = league_invites.league_id
      and leagues.user_id = auth.uid()
    )
  );

-- Player news (from Rotowire RSS)
create table player_news (
  id uuid primary key default gen_random_uuid(),
  player_name text not null,
  team text,
  headline text not null,
  raw_text text not null,
  source text not null default 'rotowire',
  published_at timestamptz not null,
  ingested_at timestamptz not null default now(),
  unique(headline, published_at)
);

-- Newsletters
create table newsletters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade not null,
  league_id uuid references leagues(id) on delete set null,
  type text not null check (type in ('personal_pulse', 'league_letter')),
  subject text not null,
  content_html text not null,
  content_text text,
  week_number int,
  share_token uuid unique not null default gen_random_uuid(),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
alter table newsletters enable row level security;
create policy "Users can view own newsletters" on newsletters
  for select using (auth.uid() = user_id);

-- League historical data. `matchup_data` stores the full WeekNarrative
-- (matchups, bench regrets, high-scoring loser, etc.) as JSON so the
-- League Letter cron can query rich history going back years.
create table league_history (
  id uuid primary key default gen_random_uuid(),
  league_id uuid references leagues(id) on delete cascade not null,
  week int not null,
  season text not null,
  matchup_data jsonb not null,
  standings jsonb,
  recorded_at timestamptz not null default now(),
  unique(league_id, week, season)
);
alter table league_history enable row level security;
create policy "Users can view own league history" on league_history
  for select using (
    exists (select 1 from leagues where leagues.id = league_history.league_id and leagues.user_id = auth.uid())
  );

-- Cached NFL player list from Sleeper (refresh daily)
create table nfl_players_cache (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- ESPN player metadata cache (shape-compatible with nfl_players_cache).
create table espn_players_cache (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Per-week projected points from ESPN's public kona_player_info endpoint.
-- Keyed `{season}:{week}`. Feeds roster-tips.
create table projections_cache (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Lightweight log of cron + webhook errors and noteworthy transient events
-- (e.g. Resend delivery_delayed). Not used for retries — purely diagnostic.
create table cron_errors (
  id uuid primary key default gen_random_uuid(),
  source text not null,        -- 'resend_webhook' | 'cron_personal_pulse' | etc.
  event_type text,             -- e.g. 'email.delivery_delayed'
  message text,
  payload jsonb,
  created_at timestamptz not null default now()
);
create index cron_errors_recent_idx on cron_errors (created_at desc);

-- Auto-create profile + default notification prefs on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email);

  insert into public.notification_prefs (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
