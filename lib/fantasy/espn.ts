import type {
  SleeperLeague,
  SleeperLeagueSettings,
  SleeperLeagueUser,
  SleeperMatchup,
  SleeperPlayer,
  SleeperRoster,
} from "@/types";
import type { SleeperTransaction } from "@/lib/sleeper";
import type { FantasyProvider, ProviderLeagueSummary } from "./provider";

// ESPN moved reads to this host in April 2024; older URLs still work but this
// is the supported one.
const READS_HOST = "https://lm-api-reads.fantasy.espn.com";
const FAN_HOST = "https://fan.api.espn.com";

export const espnPid = (id: number | string) => `espn:${id}`;

type EspnTeam = {
  id: number;
  abbrev?: string;
  name?: string;
  location?: string;
  nickname?: string;
  owners?: string[];
  primaryOwner?: string;
  record?: {
    overall?: {
      wins?: number;
      losses?: number;
      ties?: number;
      pointsFor?: number;
      pointsAgainst?: number;
    };
  };
  roster?: { entries?: EspnRosterEntry[] };
};

type EspnRosterEntry = {
  playerId: number;
  lineupSlotId: number;
  playerPoolEntry?: {
    player?: {
      id?: number;
      fullName?: string;
      firstName?: string;
      lastName?: string;
      defaultPositionId?: number;
      proTeamId?: number;
      injuryStatus?: string;
      stats?: Array<{
        statSourceId?: number;
        statSplitTypeId?: number;
        scoringPeriodId?: number;
        appliedTotal?: number;
      }>;
    };
  };
};

type EspnMember = {
  id: string;
  displayName?: string;
  firstName?: string;
  lastName?: string;
};

type EspnScheduleItem = {
  matchupPeriodId: number;
  home: { teamId: number; totalPoints?: number; rosterForCurrentScoringPeriod?: { entries?: EspnRosterEntry[] } };
  away?: { teamId: number; totalPoints?: number; rosterForCurrentScoringPeriod?: { entries?: EspnRosterEntry[] } };
};

type EspnLeagueResponse = {
  id: number;
  seasonId: number;
  scoringPeriodId?: number;
  settings?: {
    name?: string;
    size?: number;
    scheduleSettings?: {
      matchupPeriodCount?: number;
      playoffTeamCount?: number;
      playoffMatchupPeriodLength?: number;
    };
    rosterSettings?: {
      lineupSlotCounts?: Record<string, number>;
      positionLimits?: Record<string, number>;
    };
    scoringSettings?: {
      scoringItems?: Array<{ statId: number; points: number; pointsOverrides?: Record<string, number> }>;
      playerRankType?: string;
      scoringType?: string;
    };
    draftSettings?: {
      keeperCount?: number;
      keeperCountFuture?: number;
      // ESPN uses type=0 "snake" / "auction" — no redraft/keeper/dynasty enum.
      // We infer via keeperCount.
    };
  };
  teams?: EspnTeam[];
  members?: EspnMember[];
  schedule?: EspnScheduleItem[];
};

// Maps ESPN lineupSlotId → Sleeper-style roster position string.
// Reference: https://gist.github.com/nntrn/ee26cb2a0716de0947a0a4e9a157bc1c
const SLOT_TO_POS: Record<number, string> = {
  0: "QB",
  1: "TQB",
  2: "RB",
  3: "RB/WR",
  4: "WR",
  5: "WR/TE",
  6: "TE",
  7: "OP",
  8: "DT",
  9: "DE",
  10: "LB",
  11: "DL",
  12: "CB",
  13: "S",
  14: "DB",
  15: "DP",
  16: "DEF",
  17: "K",
  18: "P",
  19: "HC",
  20: "BN",
  21: "IR",
  23: "FLEX",
};

// ESPN defaultPositionId → canonical position string.
const POS_BY_ID: Record<number, string> = {
  1: "QB",
  2: "RB",
  3: "WR",
  4: "TE",
  5: "K",
  16: "DEF",
};

// ESPN proTeamId → NFL abbr. Table is stable across seasons.
// Source: same gist as above.
const PRO_TEAM_BY_ID: Record<number, string> = {
  0: "FA",
  1: "ATL", 2: "BUF", 3: "CHI", 4: "CIN", 5: "CLE", 6: "DAL", 7: "DEN",
  8: "DET", 9: "GB", 10: "TEN", 11: "IND", 12: "KC", 13: "LV", 14: "LAR",
  15: "MIA", 16: "MIN", 17: "NE", 18: "NO", 19: "NYG", 20: "NYJ", 21: "PHI",
  22: "ARI", 23: "PIT", 24: "LAC", 25: "SF", 26: "SEA", 27: "TB", 28: "WAS",
  29: "CAR", 30: "JAX", 33: "BAL", 34: "HOU",
};

const INJURY_MAP: Record<string, string> = {
  ACTIVE: "",
  NORMAL: "",
  BEREAVEMENT: "",
  DAY_TO_DAY: "Questionable",
  DOUBTFUL: "Doubtful",
  INJURY_RESERVE: "IR",
  INJURED_RESERVE_DESIGNATED_FOR_RETURN: "IR",
  OUT: "Out",
  PHYSICALLY_UNABLE_TO_PERFORM: "PUP",
  QUESTIONABLE: "Questionable",
  SUSPENSION: "Sus",
};

async function espnFetch<T>(
  url: string,
  auth: { swid: string; espnS2: string },
): Promise<T> {
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      Cookie: `SWID=${auth.swid}; espn_s2=${auth.espnS2}`,
    },
    next: { revalidate: 60 },
  });
  if (!res.ok) {
    throw new Error(`ESPN ${url} -> ${res.status}`);
  }
  return (await res.json()) as T;
}

function leagueBaseUrl(season: string, leagueId: string): string {
  return `${READS_HOST}/apis/v3/games/ffl/seasons/${season}/segments/0/leagues/${leagueId}`;
}

function managerDisplay(m: EspnMember | undefined): string {
  if (!m) return "Unknown";
  if (m.displayName && m.displayName.trim()) return m.displayName;
  const first = m.firstName ?? "";
  const last = m.lastName ?? "";
  const joined = `${first} ${last}`.trim();
  return joined || "Unknown";
}

function translateLeague(raw: EspnLeagueResponse, season: string): SleeperLeague {
  const scheduleSettings = raw.settings?.scheduleSettings;
  const keeperCount = raw.settings?.draftSettings?.keeperCount ?? 0;
  const keeperFuture = raw.settings?.draftSettings?.keeperCountFuture ?? 0;
  // ESPN has no explicit redraft/keeper/dynasty enum. Heuristic: any
  // keeperCount indicates keeper-or-dynasty; distinguishing dynasty from
  // keeper is brittle from settings alone, so default to keeper when
  // keepers > 0. Users with true dynasty leagues will skew closer to
  // redraft-with-keepers analytics than to full Sleeper dynasty anyway.
  const formatType = keeperCount > 0 || keeperFuture > 0 ? 1 : 0;

  const lineupSlotCounts = raw.settings?.rosterSettings?.lineupSlotCounts ?? {};
  const rosterPositions: string[] = [];
  for (const [slotId, count] of Object.entries(lineupSlotCounts)) {
    const pos = SLOT_TO_POS[Number(slotId)] ?? "BN";
    for (let i = 0; i < (count ?? 0); i++) rosterPositions.push(pos);
  }

  // Approximate Sleeper's PPR setting from scoring items. statId 53 is receptions.
  const scoringItems = raw.settings?.scoringSettings?.scoringItems ?? [];
  const recEntry = scoringItems.find((s) => s.statId === 53);
  const ppr = recEntry?.points ?? 0;

  const settings: SleeperLeagueSettings = {
    type: formatType,
    max_keepers: keeperCount,
    playoff_teams: scheduleSettings?.playoffTeamCount,
    playoff_week_start: scheduleSettings?.matchupPeriodCount
      ? scheduleSettings.matchupPeriodCount + 1
      : undefined,
    leg: raw.scoringPeriodId,
    last_scored_leg: raw.scoringPeriodId,
  };

  return {
    league_id: String(raw.id),
    name: raw.settings?.name ?? "ESPN League",
    season,
    sport: "nfl",
    avatar: null,
    scoring_settings: { rec: ppr },
    settings,
    roster_positions: rosterPositions,
    total_rosters: raw.settings?.size ?? raw.teams?.length ?? 0,
  };
}

function translateRosters(raw: EspnLeagueResponse): SleeperRoster[] {
  const teams = raw.teams ?? [];
  return teams.map((t) => {
    const entries = t.roster?.entries ?? [];
    const players: string[] = [];
    const starters: string[] = [];
    for (const e of entries) {
      const pid = espnPid(e.playerId);
      players.push(pid);
      // Slots 20 (BN) and 21 (IR) are NOT starters; everything else is.
      if (e.lineupSlotId !== 20 && e.lineupSlotId !== 21) starters.push(pid);
    }
    const rec = t.record?.overall ?? {};
    return {
      roster_id: t.id,
      owner_id: t.primaryOwner ?? (t.owners?.[0] ?? ""),
      league_id: String(raw.id),
      players,
      starters,
      settings: {
        wins: rec.wins ?? 0,
        losses: rec.losses ?? 0,
        ties: rec.ties ?? 0,
        fpts: rec.pointsFor ?? 0,
        fpts_against: rec.pointsAgainst ?? 0,
      },
    };
  });
}

function translateUsers(raw: EspnLeagueResponse): SleeperLeagueUser[] {
  const members = raw.members ?? [];
  const teamByOwner = new Map<string, EspnTeam>();
  for (const t of raw.teams ?? []) {
    const owner = t.primaryOwner ?? t.owners?.[0];
    if (owner) teamByOwner.set(owner, t);
  }
  return members.map((m) => {
    const team = teamByOwner.get(m.id);
    const teamName =
      team?.name ||
      [team?.location, team?.nickname].filter(Boolean).join(" ").trim() ||
      undefined;
    return {
      user_id: m.id,
      display_name: managerDisplay(m),
      avatar: null,
      metadata: teamName ? { team_name: teamName } : undefined,
    };
  });
}

function projectedFor(
  stats: NonNullable<EspnRosterEntry["playerPoolEntry"]>["player"] extends infer P
    ? P extends { stats?: infer S }
      ? S
      : never
    : never,
  scoringPeriodId: number,
): number {
  // statSourceId=1 is projections, 0 is actual. statSplitTypeId=1 is weekly.
  const arr = Array.isArray(stats) ? stats : [];
  for (const s of arr as Array<{
    statSourceId?: number;
    statSplitTypeId?: number;
    scoringPeriodId?: number;
    appliedTotal?: number;
  }>) {
    if (
      s.statSourceId === 0 &&
      s.statSplitTypeId === 1 &&
      s.scoringPeriodId === scoringPeriodId
    ) {
      return s.appliedTotal ?? 0;
    }
  }
  return 0;
}

function translateMatchups(
  raw: EspnLeagueResponse,
  week: number,
): SleeperMatchup[] {
  const schedule = (raw.schedule ?? []).filter(
    (s) => s.matchupPeriodId === week,
  );
  const out: SleeperMatchup[] = [];
  for (let idx = 0; idx < schedule.length; idx++) {
    const m = schedule[idx];
    const matchupId = idx + 1;
    const sides = [m.home, m.away].filter(
      (s): s is NonNullable<typeof s> => !!s,
    );
    for (const side of sides) {
      const entries = side.rosterForCurrentScoringPeriod?.entries ?? [];
      const players: string[] = [];
      const starters: string[] = [];
      const startersPoints: number[] = [];
      const playersPoints: Record<string, number> = {};
      for (const e of entries) {
        const pid = espnPid(e.playerId);
        players.push(pid);
        const pts = projectedFor(
          e.playerPoolEntry?.player?.stats ?? [],
          week,
        );
        playersPoints[pid] = pts;
        if (e.lineupSlotId !== 20 && e.lineupSlotId !== 21) {
          starters.push(pid);
          startersPoints.push(pts);
        }
      }
      out.push({
        roster_id: side.teamId,
        matchup_id: matchupId,
        points: side.totalPoints ?? 0,
        players,
        starters,
        starters_points: startersPoints,
        players_points: playersPoints,
      });
    }
  }
  return out;
}

function translatePlayers(raw: EspnLeagueResponse): Record<string, SleeperPlayer> {
  const out: Record<string, SleeperPlayer> = {};
  for (const t of raw.teams ?? []) {
    for (const e of t.roster?.entries ?? []) {
      const p = e.playerPoolEntry?.player;
      if (!p) continue;
      const pid = espnPid(e.playerId);
      const position = p.defaultPositionId
        ? POS_BY_ID[p.defaultPositionId] ?? null
        : null;
      const team = p.proTeamId ? PRO_TEAM_BY_ID[p.proTeamId] ?? null : null;
      const first = p.firstName ?? "";
      const last = p.lastName ?? "";
      const full = p.fullName ?? `${first} ${last}`.trim();
      const injury = p.injuryStatus ? INJURY_MAP[p.injuryStatus] ?? "" : "";
      out[pid] = {
        player_id: pid,
        first_name: first,
        last_name: last,
        full_name: full,
        team,
        position,
        injury_status: injury || null,
      };
    }
  }
  return out;
}

export type EspnAuth = { swid: string; espnS2: string };

export function makeEspnProvider(params: {
  auth: EspnAuth;
  season: string;
}): FantasyProvider {
  const { auth, season } = params;

  const cachedPlayersByLeague = new Map<string, Record<string, SleeperPlayer>>();

  async function fetchLeague(
    leagueId: string,
    views: string[],
  ): Promise<EspnLeagueResponse> {
    const u = `${leagueBaseUrl(season, leagueId)}?${views.map((v) => `view=${v}`).join("&")}`;
    return espnFetch<EspnLeagueResponse>(u, auth);
  }

  return {
    kind: "espn",

    async getLeague(leagueId: string): Promise<SleeperLeague> {
      const raw = await fetchLeague(leagueId, ["mSettings"]);
      return translateLeague(raw, season);
    },

    async getLeagueRosters(leagueId: string): Promise<SleeperRoster[]> {
      const raw = await fetchLeague(leagueId, ["mTeam", "mRoster"]);
      // Cache the player metadata for this league so getProviderPlayers can
      // serve it without another round-trip.
      cachedPlayersByLeague.set(leagueId, translatePlayers(raw));
      return translateRosters(raw);
    },

    async getLeagueUsers(leagueId: string): Promise<SleeperLeagueUser[]> {
      const raw = await fetchLeague(leagueId, ["mTeam"]);
      return translateUsers(raw);
    },

    async getMatchups(
      leagueId: string,
      week: number,
    ): Promise<SleeperMatchup[]> {
      const raw = await fetchLeague(leagueId, [
        "mMatchup",
        "mMatchupScore",
        "mBoxScore",
      ]);
      return translateMatchups(raw, week);
    },

    async getTransactions(): Promise<SleeperTransaction[]> {
      // ESPN exposes transactions via a separate view, but the data shape
      // doesn't map cleanly (no FAAB, different ordering). For v1 we return
      // an empty list — downstream summarizeTransactions handles that fine.
      return [];
    },

    async getLeagueChain(leagueId: string) {
      // ESPN has no previous_league_id chain. Return current only.
      const league = await this.getLeague(leagueId);
      return [league];
    },

    async listUserLeagues(targetSeason: string): Promise<ProviderLeagueSummary[]> {
      // ESPN's fan endpoint returns memberships across fantasy games.
      const u = `${FAN_HOST}/apis/v2/fans/${auth.swid}?view=chui_default`;
      type FanResponse = {
        preferences?: Array<{
          type?: { code?: number };
          metaData?: {
            entry?: {
              entryId?: number;
              groupId?: number;
              seasonId?: number;
              abbrev?: string;
              entryMetadata?: { leagueName?: string; leagueId?: number };
              groups?: Array<{
                groupId?: number;
                groupName?: string;
                seasonId?: number;
              }>;
            };
          };
        }>;
      };
      let raw: FanResponse;
      try {
        raw = await espnFetch<FanResponse>(u, auth);
      } catch {
        return [];
      }
      const out: ProviderLeagueSummary[] = [];
      for (const pref of raw.preferences ?? []) {
        const entry = pref.metaData?.entry;
        if (!entry) continue;
        const leagueIdNum =
          entry.entryMetadata?.leagueId ?? entry.groups?.[0]?.groupId;
        const name =
          entry.entryMetadata?.leagueName ?? entry.groups?.[0]?.groupName;
        const seasonId = entry.seasonId ?? entry.groups?.[0]?.seasonId;
        if (!leagueIdNum || !name || !seasonId) continue;
        if (String(seasonId) !== targetSeason) continue;
        out.push({
          league_id: String(leagueIdNum),
          name,
          season: String(seasonId),
        });
      }
      return out;
    },

    async getProviderPlayers(): Promise<Record<string, SleeperPlayer>> {
      const merged: Record<string, SleeperPlayer> = {};
      for (const m of cachedPlayersByLeague.values()) {
        Object.assign(merged, m);
      }
      return merged;
    },
  };
}

// Exposed for tests.
export const _test = {
  translateLeague,
  translateRosters,
  translateUsers,
  translateMatchups,
  translatePlayers,
};
