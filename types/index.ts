export type PlanTier = "free" | "starter" | "pro" | "commish";
export type LeagueType = "fantasy" | "real_team";
export type FantasyProviderKind = "sleeper" | "espn";
export type NewsletterType = "personal_pulse" | "league_letter";
export type LeagueLetterTone = "funny_savage" | "analytical_edge" | "pure_chaos";

export type Profile = {
  id: string;
  email: string;
  phone: string | null;
  stripe_customer_id: string | null;
  plan_tier: PlanTier;
  unsubscribe_token: string;
  created_at: string;
  updated_at: string;
};

export type UnsubscribeKind = "personal_pulse" | "league_letter" | "all";

export type SleeperConnection = {
  id: string;
  user_id: string;
  sleeper_username: string;
  sleeper_user_id: string;
  avatar_url: string | null;
  connected_at: string;
};

export type EspnConnection = {
  id: string;
  user_id: string;
  swid: string;
  espn_s2: string;
  espn_user_id: string | null;
  espn_display_name: string | null;
  connected_at: string;
};

export type League = {
  id: string;
  user_id: string;
  type: LeagueType;
  provider: FantasyProviderKind;
  provider_league_id: string | null;
  sleeper_league_id: string | null;
  nfl_team: string | null;
  league_name: string;
  sport: string;
  season: string;
  roster_ids: Record<string, unknown> | null;
  personal_pulse_enabled: boolean;
  league_letter_enabled: boolean;
  league_letter_tone: LeagueLetterTone | null;
  manager_nicknames: Record<string, string> | null;
  is_active: boolean;
  created_at: string;
};

export type NotificationPrefs = {
  id: string;
  user_id: string;
  email_enabled: boolean;
  personal_pulse_email_enabled: boolean;
  league_letter_email_enabled: boolean;
  sms_enabled: boolean;
  send_time: string;
  timezone: string;
  digest_frequency: string;
};

export type PlayerNews = {
  id: string;
  player_name: string;
  team: string | null;
  headline: string;
  raw_text: string;
  source: string;
  published_at: string;
  ingested_at: string;
};

export type Newsletter = {
  id: string;
  user_id: string;
  league_id: string | null;
  type: NewsletterType;
  subject: string;
  content_html: string;
  content_text: string | null;
  week_number: number | null;
  share_token: string;
  sent_at: string | null;
  created_at: string;
};

export type LeagueInvite = {
  id: string;
  league_id: string;
  email: string;
  display_name: string | null;
  invite_token: string;
  opted_out: boolean;
  opted_out_at: string | null;
  added_by: string | null;
  created_at: string;
};

export type LeagueHistory = {
  id: string;
  league_id: string;
  week: number;
  season: string;
  matchup_data: unknown;
  standings: unknown;
  recorded_at: string;
};

// Sleeper API response shapes
export type SleeperUser = {
  user_id: string;
  username: string;
  display_name: string;
  avatar: string | null;
};

export type SleeperLeagueSettings = {
  playoff_week_start?: number;
  playoff_teams?: number;
  playoff_round_type?: number;
  last_scored_leg?: number;
  leg?: number;
  // Sleeper convention: 0 = redraft, 1 = keeper, 2 = dynasty.
  type?: number;
  max_keepers?: number;
  // Rarely set explicitly — most leagues derive QB count from roster_positions.
  num_qbs?: number;
  [k: string]: unknown;
};

export type LeagueFormat = "redraft" | "keeper" | "dynasty";

export type SleeperLeague = {
  league_id: string;
  name: string;
  season: string;
  sport: string;
  avatar: string | null;
  scoring_settings?: Record<string, number>;
  settings?: SleeperLeagueSettings;
  // Starting lineup + bench slots, e.g. ["QB","RB","RB","WR","WR","WR","TE","FLEX","SUPER_FLEX","K","DEF","BN",...].
  roster_positions?: string[];
  total_rosters: number;
};

export type SleeperRoster = {
  roster_id: number;
  owner_id: string;
  league_id: string;
  players: string[] | null;
  starters: string[] | null;
  settings: {
    wins: number;
    losses: number;
    ties: number;
    fpts: number;
    fpts_decimal?: number;
    fpts_against?: number;
  };
};

export type SleeperLeagueUser = {
  user_id: string;
  display_name: string;
  avatar: string | null;
  metadata?: { team_name?: string };
};

export type SleeperMatchup = {
  roster_id: number;
  matchup_id: number;
  points: number;
  players: string[] | null;
  starters: string[] | null;
  starters_points: number[] | null;
  players_points: Record<string, number> | null;
};

export type SleeperPlayer = {
  player_id: string;
  first_name: string;
  last_name: string;
  full_name?: string;
  team: string | null;
  position: string | null;
  status?: string | null;
  injury_status?: string | null;
};

export type SleeperTransaction = {
  transaction_id: string;
  type: "waiver" | "free_agent" | "trade";
  status: "complete" | "failed";
  adds: Record<string, number> | null;
  drops: Record<string, number> | null;
  roster_ids: number[];
  waiver_budget?: Array<{ sender: number; receiver: number; amount: number }>;
  created: number;
  settings?: { waiver_bid?: number };
};

export const PLAN_LIMITS = {
  free:    { leagues: 1,        sms: false, leagueLetter: false, leagueLettersMax: 0,        nicknames: false },
  starter: { leagues: 3,        sms: true,  leagueLetter: false, leagueLettersMax: 0,        nicknames: false },
  pro:     { leagues: Infinity, sms: true,  leagueLetter: true,  leagueLettersMax: 1,        nicknames: true  },
  commish: { leagues: Infinity, sms: true,  leagueLetter: true,  leagueLettersMax: Infinity, nicknames: true  },
} as const satisfies Record<
  PlanTier,
  {
    leagues: number;
    sms: boolean;
    leagueLetter: boolean;
    leagueLettersMax: number;
    nicknames: boolean;
  }
>;

export const NFL_TEAMS = [
  { abbr: "ARI", name: "Arizona Cardinals" },
  { abbr: "ATL", name: "Atlanta Falcons" },
  { abbr: "BAL", name: "Baltimore Ravens" },
  { abbr: "BUF", name: "Buffalo Bills" },
  { abbr: "CAR", name: "Carolina Panthers" },
  { abbr: "CHI", name: "Chicago Bears" },
  { abbr: "CIN", name: "Cincinnati Bengals" },
  { abbr: "CLE", name: "Cleveland Browns" },
  { abbr: "DAL", name: "Dallas Cowboys" },
  { abbr: "DEN", name: "Denver Broncos" },
  { abbr: "DET", name: "Detroit Lions" },
  { abbr: "GB", name: "Green Bay Packers" },
  { abbr: "HOU", name: "Houston Texans" },
  { abbr: "IND", name: "Indianapolis Colts" },
  { abbr: "JAX", name: "Jacksonville Jaguars" },
  { abbr: "KC", name: "Kansas City Chiefs" },
  { abbr: "LV", name: "Las Vegas Raiders" },
  { abbr: "LAC", name: "Los Angeles Chargers" },
  { abbr: "LAR", name: "Los Angeles Rams" },
  { abbr: "MIA", name: "Miami Dolphins" },
  { abbr: "MIN", name: "Minnesota Vikings" },
  { abbr: "NE", name: "New England Patriots" },
  { abbr: "NO", name: "New Orleans Saints" },
  { abbr: "NYG", name: "New York Giants" },
  { abbr: "NYJ", name: "New York Jets" },
  { abbr: "PHI", name: "Philadelphia Eagles" },
  { abbr: "PIT", name: "Pittsburgh Steelers" },
  { abbr: "SF", name: "San Francisco 49ers" },
  { abbr: "SEA", name: "Seattle Seahawks" },
  { abbr: "TB", name: "Tampa Bay Buccaneers" },
  { abbr: "TEN", name: "Tennessee Titans" },
  { abbr: "WAS", name: "Washington Commanders" },
] as const;
