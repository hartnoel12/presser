import {
  getLeague,
  getLeagueRosters,
  getLeagueUsers,
  getMatchups,
  getTransactions,
  getLeagueChain,
  getUserLeagues,
} from "@/lib/sleeper";
import type { FantasyProvider, ProviderLeagueSummary } from "./provider";

export function makeSleeperProvider(params: {
  sleeperUserId?: string | null;
}): FantasyProvider {
  return {
    kind: "sleeper",
    getLeague,
    getLeagueRosters,
    getLeagueUsers,
    getMatchups,
    getTransactions,
    getLeagueChain,
    async listUserLeagues(season: string): Promise<ProviderLeagueSummary[]> {
      if (!params.sleeperUserId) return [];
      const leagues = await getUserLeagues(params.sleeperUserId, season);
      return leagues.map((l) => ({
        league_id: l.league_id,
        name: l.name,
        season: l.season,
      }));
    },
  };
}
