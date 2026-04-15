import type {
  SleeperLeague,
  SleeperLeagueUser,
  SleeperMatchup,
  SleeperRoster,
  SleeperPlayer,
} from "@/types";
import type { SleeperTransaction } from "@/lib/sleeper";

export type ProviderLeagueSummary = {
  league_id: string;
  name: string;
  season: string;
};

// FantasyProvider returns Sleeper-shaped objects. All existing downstream
// analytics (lib/league-analytics.ts, lib/playoff-odds.ts, the Anthropic
// prompts) already consume those shapes, so normalizing at the fetch edge
// leaves the rest of the codebase untouched.
export interface FantasyProvider {
  kind: "sleeper" | "espn";
  getLeague(leagueId: string): Promise<SleeperLeague>;
  getLeagueRosters(leagueId: string): Promise<SleeperRoster[]>;
  getLeagueUsers(leagueId: string): Promise<SleeperLeagueUser[]>;
  getMatchups(leagueId: string, week: number): Promise<SleeperMatchup[]>;
  getTransactions(leagueId: string, week: number): Promise<SleeperTransaction[]>;
  // Sleeper walks previous_league_id for dynasty/keeper history. ESPN has no
  // equivalent — it returns [currentLeague] so downstream code degrades cleanly.
  getLeagueChain(
    leagueId: string,
    maxDepth?: number,
  ): Promise<Array<SleeperLeague & { previous_league_id?: string | null }>>;
  listUserLeagues(season: string): Promise<ProviderLeagueSummary[]>;
  // Supplemental: player metadata the provider knows about. Merged into the
  // cached NFL players blob by the cron layer.
  getProviderPlayers?(): Promise<Record<string, SleeperPlayer>>;
}
