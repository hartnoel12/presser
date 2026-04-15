import type {
  SleeperLeague,
  SleeperLeagueUser,
  SleeperMatchup,
  SleeperPlayer,
  SleeperRoster,
  SleeperUser,
} from "@/types";

const BASE = "https://api.sleeper.app/v1";

async function sleeperFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { Accept: "application/json" },
    next: { revalidate: 60 },
  });
  if (!res.ok) {
    throw new Error(`Sleeper ${path} -> ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function getUser(usernameOrId: string): Promise<SleeperUser> {
  return sleeperFetch<SleeperUser>(`/user/${encodeURIComponent(usernameOrId)}`);
}

export async function getUserLeagues(
  userId: string,
  season: string,
): Promise<SleeperLeague[]> {
  return sleeperFetch<SleeperLeague[]>(
    `/user/${userId}/leagues/nfl/${season}`,
  );
}

export async function getLeagueRosters(
  leagueId: string,
): Promise<SleeperRoster[]> {
  return sleeperFetch<SleeperRoster[]>(`/league/${leagueId}/rosters`);
}

export async function getLeagueUsers(
  leagueId: string,
): Promise<SleeperLeagueUser[]> {
  return sleeperFetch<SleeperLeagueUser[]>(`/league/${leagueId}/users`);
}

export async function getMatchups(
  leagueId: string,
  week: number,
): Promise<SleeperMatchup[]> {
  return sleeperFetch<SleeperMatchup[]>(
    `/league/${leagueId}/matchups/${week}`,
  );
}

export async function getLeague(leagueId: string): Promise<SleeperLeague> {
  return sleeperFetch<SleeperLeague>(`/league/${leagueId}`);
}

// Sleeper's league record exposes `previous_league_id` which chains year-over-year
// for dynasty/keeper leagues. Walk the chain to collect prior seasons.
export async function getLeagueChain(
  currentLeagueId: string,
  maxDepth = 6,
): Promise<Array<SleeperLeague & { previous_league_id?: string | null }>> {
  type Chained = SleeperLeague & { previous_league_id?: string | null };
  const chain: Chained[] = [];
  let id: string | null = currentLeagueId;
  for (let i = 0; i < maxDepth && id; i++) {
    try {
      const l: Chained = await sleeperFetch<Chained>(`/league/${id}`);
      chain.push(l);
      id = l.previous_league_id ?? null;
    } catch {
      break;
    }
  }
  return chain;
}

export type SleeperTransaction = {
  transaction_id: string;
  type: "waiver" | "free_agent" | "trade";
  status: "complete" | "failed";
  adds: Record<string, number> | null;
  drops: Record<string, number> | null;
  roster_ids: number[];
  waiver_budget?: Array<{
    sender: number;
    receiver: number;
    amount: number;
  }>;
  created: number;
  settings?: { waiver_bid?: number };
};

export async function getTransactions(
  leagueId: string,
  week: number,
): Promise<SleeperTransaction[]> {
  return sleeperFetch<SleeperTransaction[]>(
    `/league/${leagueId}/transactions/${week}`,
  );
}

export type NFLState = {
  week: number;
  season_type: string;
  season: string;
  display_week: number;
  leg: number;
};

export async function getNFLState(): Promise<NFLState> {
  return sleeperFetch<NFLState>("/state/nfl");
}

// Sleeper's player list is ~5MB. Use getCachedNFLPlayers() in app code;
// this is the raw fetcher used by the daily refresh + as a stale-cache
// fallback.
export async function fetchAllNFLPlayers(): Promise<
  Record<string, SleeperPlayer>
> {
  const res = await fetch(`${BASE}/players/nfl`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Sleeper players -> ${res.status}`);
  return (await res.json()) as Record<string, SleeperPlayer>;
}

const PLAYERS_CACHE_KEY = "nfl";
// Auto-refresh fallback: if no scheduled refresh has happened in this many
// hours (e.g. cron is down), fetch live to avoid stale injury data.
const STALE_AFTER_HOURS = 18;

// Loose type — Supabase's generated types are deeply nested and trip the
// TS instantiation-depth limit when used through generic helpers.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AdminClientLike = any;

export async function getCachedNFLPlayers(
  supabaseAdmin: AdminClientLike,
  options: { forceRefresh?: boolean } = {},
): Promise<Record<string, SleeperPlayer>> {
  if (!options.forceRefresh) {
    const { data } = await supabaseAdmin
      .from("nfl_players_cache")
      .select("data, updated_at")
      .eq("id", PLAYERS_CACHE_KEY)
      .maybeSingle();
    if (data) {
      const ageH =
        (Date.now() - new Date(data.updated_at).getTime()) / (60 * 60 * 1000);
      if (ageH < STALE_AFTER_HOURS) {
        return data.data as Record<string, SleeperPlayer>;
      }
    }
  }
  const fresh = await fetchAllNFLPlayers();
  await supabaseAdmin.from("nfl_players_cache").upsert({
    id: PLAYERS_CACHE_KEY,
    data: fresh,
    updated_at: new Date().toISOString(),
  });
  return fresh;
}

export function sleeperAvatarUrl(avatarId: string | null | undefined) {
  if (!avatarId) return null;
  return `https://sleepercdn.com/avatars/thumbs/${avatarId}`;
}

export function currentNFLSeason(today = new Date()): string {
  // NFL season technically rolls to next year after Super Bowl in Feb.
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth();
  return month >= 2 ? String(year) : String(year - 1);
}
