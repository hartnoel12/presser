import type { League } from "@/types";
import type { FantasyProvider } from "./provider";
import { makeSleeperProvider } from "./sleeper";
import { makeEspnProvider } from "./espn";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AdminClientLike = any;

/**
 * Build the provider needed to fetch data for `league`. Reads the matching
 * connection row for `league.user_id` + `league.provider` and returns a
 * configured provider instance. Returns null if the connection is missing
 * (e.g. user disconnected the account but left leagues behind).
 */
export async function getProviderForLeague(
  league: Pick<League, "provider" | "user_id" | "season">,
  supabase: AdminClientLike,
): Promise<FantasyProvider | null> {
  if (league.provider === "sleeper") {
    const { data } = await supabase
      .from("sleeper_connections")
      .select("sleeper_user_id")
      .eq("user_id", league.user_id)
      .maybeSingle();
    return makeSleeperProvider({
      sleeperUserId: (data?.sleeper_user_id as string | undefined) ?? null,
    });
  }
  if (league.provider === "espn") {
    const { data } = await supabase
      .from("espn_connections")
      .select("swid, espn_s2, espn_user_id")
      .eq("user_id", league.user_id)
      .maybeSingle();
    if (!data?.swid || !data?.espn_s2) return null;
    return makeEspnProvider({
      auth: { swid: data.swid as string, espnS2: data.espn_s2 as string },
      season: league.season,
    });
  }
  return null;
}

export { makeSleeperProvider, makeEspnProvider };
export type { FantasyProvider, ProviderLeagueSummary } from "./provider";
