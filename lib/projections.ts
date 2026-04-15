import { espnPid } from "@/lib/fantasy/espn";

// ESPN's public kona_player_info endpoint returns projected + actual stats
// for every NFL player. No auth required — despite living under the fantasy
// API, this specific view is keyed off a league-defaults URL that doesn't
// check ownership.
//
// Returned map key is the provider-agnostic pid:
//   - "espn:<id>" for ESPN's integer ids
//   - "<id>" (Sleeper id) filled in by the caller after id-mapping
// This module only populates the ESPN-keyed half. See lib/player-id-map.ts
// for Sleeper mirroring.

const BASE = "https://lm-api-reads.fantasy.espn.com";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

type KonaPlayer = {
  id: number;
  fullName?: string;
  defaultPositionId?: number;
  proTeamId?: number;
  stats?: Array<{
    statSourceId?: number;
    statSplitTypeId?: number;
    scoringPeriodId?: number;
    appliedTotal?: number;
  }>;
};

type KonaResponse = { players?: Array<{ player: KonaPlayer }> };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AdminClientLike = any;

const _memCache = new Map<string, { data: WeeklyProjections; at: number }>();

export type WeeklyProjections = {
  season: string;
  week: number;
  projByPid: Record<string, number>;
  // Flat metadata a caller can use to mirror projections onto Sleeper ids.
  playersByEspnId: Record<
    string,
    { fullName: string; positionId: number | null; proTeamId: number | null }
  >;
};

export async function fetchProjectionsFromEspn(
  season: string,
  week: number,
): Promise<WeeklyProjections> {
  const url = `${BASE}/apis/v3/games/ffl/seasons/${season}/segments/0/leaguedefaults/3?view=kona_player_info`;
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      // This specific filter tells ESPN which scoringPeriod we want
      // projections for. Without it, the payload is multi-week and huge.
      "x-fantasy-filter": JSON.stringify({
        players: {
          filterStatsForTopScoringPeriodIds: {
            value: 1,
            additionalValue: [`00${season}`, `10${season}`, `02${season}`, `01${season}`],
          },
        },
      }),
    },
    next: { revalidate: 60 * 60 },
  });
  if (!res.ok) throw new Error(`kona_player_info -> ${res.status}`);
  const json = (await res.json()) as KonaResponse;
  const projByPid: Record<string, number> = {};
  const playersByEspnId: WeeklyProjections["playersByEspnId"] = {};
  for (const wrap of json.players ?? []) {
    const p = wrap.player;
    if (!p?.id) continue;
    const pts = pickProjected(p.stats ?? [], Number(season), week);
    const pid = espnPid(p.id);
    projByPid[pid] = pts;
    playersByEspnId[String(p.id)] = {
      fullName: p.fullName ?? "",
      positionId: p.defaultPositionId ?? null,
      proTeamId: p.proTeamId ?? null,
    };
  }
  return { season, week, projByPid, playersByEspnId };
}

function pickProjected(
  stats: NonNullable<KonaPlayer["stats"]>,
  seasonNum: number,
  week: number,
): number {
  // statSourceId=1 is projection, statSplitTypeId=1 is per-week.
  for (const s of stats) {
    if (
      s.statSourceId === 1 &&
      s.statSplitTypeId === 1 &&
      s.scoringPeriodId === week
    ) {
      return s.appliedTotal ?? 0;
    }
  }
  // Fall back to season-projection average (statSplitTypeId=0) divided by 17.
  for (const s of stats) {
    if (s.statSourceId === 1 && s.statSplitTypeId === 0) {
      const total = s.appliedTotal ?? 0;
      return total > 0 ? total / 17 : 0;
    }
  }
  void seasonNum;
  return 0;
}

export async function getWeeklyProjections(
  supabase: AdminClientLike,
  season: string,
  week: number,
): Promise<WeeklyProjections> {
  const key = `${season}:${week}`;
  const memHit = _memCache.get(key);
  if (memHit && Date.now() - memHit.at < CACHE_TTL_MS) return memHit.data;

  const { data: dbHit } = await supabase
    .from("projections_cache")
    .select("data, updated_at")
    .eq("id", key)
    .maybeSingle();
  if (dbHit) {
    const ageMs = Date.now() - new Date(dbHit.updated_at).getTime();
    if (ageMs < CACHE_TTL_MS) {
      const data = dbHit.data as WeeklyProjections;
      _memCache.set(key, { data, at: Date.now() });
      return data;
    }
  }

  const fresh = await fetchProjectionsFromEspn(season, week);
  _memCache.set(key, { data: fresh, at: Date.now() });
  await supabase.from("projections_cache").upsert({
    id: key,
    data: fresh,
    updated_at: new Date().toISOString(),
  });
  return fresh;
}

// Given a Sleeper player map, mirror the ESPN projections onto Sleeper ids
// by matching on full name (case-insensitive). Silent falls through when no
// match — downstream code tolerates missing projection entries.
export function mirrorProjectionsToSleeperIds(
  proj: WeeklyProjections,
  sleeperPlayers: Record<
    string,
    { first_name: string; last_name: string; full_name?: string }
  >,
): Record<string, number> {
  const byName = new Map<string, number>();
  for (const [espnId, meta] of Object.entries(proj.playersByEspnId)) {
    if (!meta.fullName) continue;
    byName.set(meta.fullName.toLowerCase(), proj.projByPid[espnPid(espnId)] ?? 0);
  }
  const out: Record<string, number> = {};
  for (const [pid, sp] of Object.entries(sleeperPlayers)) {
    const full = (sp.full_name ?? `${sp.first_name} ${sp.last_name}`).toLowerCase();
    const v = byName.get(full);
    if (typeof v === "number") out[pid] = v;
  }
  return out;
}

export function _clearProjectionsCache() {
  _memCache.clear();
}
