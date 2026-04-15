// Free, no-auth NFL scoreboard from ESPN.
const BASE = "https://site.api.espn.com/apis/site/v2/sports/football/nfl";

export type NFLGame = {
  gameId: string;
  kickoff: string; // ISO
  status: "scheduled" | "in_progress" | "final";
  home: {
    team: string;
    abbr: string;
    record?: string;
  };
  away: {
    team: string;
    abbr: string;
    record?: string;
  };
  spread?: string; // e.g. "DAL -3.5"
  overUnder?: number;
  broadcast?: string;
  venue?: string;
};

type EspnEvent = {
  id: string;
  date: string;
  status?: { type?: { name?: string; state?: string } };
  competitions?: Array<{
    competitors?: Array<{
      homeAway: "home" | "away";
      team?: { displayName?: string; abbreviation?: string };
      records?: Array<{ summary?: string }>;
    }>;
    odds?: Array<{ details?: string; overUnder?: number }>;
    broadcasts?: Array<{ names?: string[] }>;
    venue?: { fullName?: string };
  }>;
};

function statusFromName(name?: string): NFLGame["status"] {
  const n = (name ?? "").toUpperCase();
  if (n.includes("FINAL")) return "final";
  if (n.includes("IN") || n.includes("PROGRESS")) return "in_progress";
  return "scheduled";
}

export async function getNFLScoreboard(week: number): Promise<NFLGame[]> {
  const url = `${BASE}/scoreboard?week=${week}`;
  const res = await fetch(url, { next: { revalidate: 60 * 30 } });
  if (!res.ok) throw new Error(`ESPN scoreboard ${week} -> ${res.status}`);
  const data = (await res.json()) as { events?: EspnEvent[] };
  const events = data.events ?? [];
  const games: NFLGame[] = [];
  for (const ev of events) {
    const comp = ev.competitions?.[0];
    if (!comp) continue;
    const home = comp.competitors?.find((c) => c.homeAway === "home");
    const away = comp.competitors?.find((c) => c.homeAway === "away");
    if (!home || !away) continue;
    games.push({
      gameId: ev.id,
      kickoff: ev.date,
      status: statusFromName(ev.status?.type?.name),
      home: {
        team: home.team?.displayName ?? "?",
        abbr: home.team?.abbreviation ?? "?",
        record: home.records?.[0]?.summary,
      },
      away: {
        team: away.team?.displayName ?? "?",
        abbr: away.team?.abbreviation ?? "?",
        record: away.records?.[0]?.summary,
      },
      spread: comp.odds?.[0]?.details,
      overUnder: comp.odds?.[0]?.overUnder,
      broadcast: comp.broadcasts?.[0]?.names?.join("/"),
      venue: comp.venue?.fullName,
    });
  }
  return games;
}

/**
 * Pick games most relevant to a fantasy league: ones whose teams have rostered
 * players, ranked by "starpower" (sum of league rosters represented).
 */
export function pickWatchlistGames(
  games: NFLGame[],
  rosteredTeamCounts: Record<string, number>,
  limit = 3,
): NFLGame[] {
  const scored = games.map((g) => {
    const homeC = rosteredTeamCounts[g.home.abbr] ?? 0;
    const awayC = rosteredTeamCounts[g.away.abbr] ?? 0;
    return { game: g, score: homeC + awayC };
  });
  scored.sort((a, b) => b.score - a.score);
  // Skip games already final.
  return scored
    .filter((s) => s.game.status !== "final")
    .slice(0, limit)
    .map((s) => s.game);
}

/**
 * Tally per-team rostered-player counts from a league's rosters + player map.
 */
export function rosteredTeamCounts(
  rosters: Array<{ players: string[] | null }>,
  players: Record<string, { team: string | null }>,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of rosters) {
    for (const pid of r.players ?? []) {
      const t = players[pid]?.team;
      if (!t) continue;
      counts[t] = (counts[t] ?? 0) + 1;
    }
  }
  return counts;
}
