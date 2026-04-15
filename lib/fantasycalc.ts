// FantasyCalc public values API — free, no auth required.
// https://www.fantasycalc.com/values — returns per-player dynasty or redraft
// market values expressed as KeepTradeCut-style 0-10000 scores.
//
// We normalize to a `value` between 0-100 for rendering and consumption.

const BASE = "https://api.fantasycalc.com";

export type FantasyCalcPlayer = {
  id?: number;
  sleeperId?: string;
  name: string;
  position: string;
  team?: string | null;
  value: number; // normalized 0-100
  rawValue: number; // the underlying 0-10000ish score
  overallRank?: number;
  positionRank?: number;
};

type FCRawEntry = {
  player: {
    name?: string;
    sleeperId?: string;
    position?: string;
    maybeTeam?: string | null;
    mflId?: string;
    id?: number;
  };
  value: number;
  overallRank?: number;
  positionRank?: number;
};

// In-process cache. Values don't change more than ~daily so this is fine.
const _cache = new Map<string, { data: FantasyCalcPlayer[]; at: number }>();
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;

function normalizeValue(raw: number, maxRaw: number): number {
  if (maxRaw <= 0) return 0;
  return Math.round((raw / maxRaw) * 100 * 10) / 10;
}

export async function getFantasyCalcValues(opts: {
  isDynasty: boolean;
  numQbs?: number;
  numTeams?: number;
  ppr?: number;
}): Promise<FantasyCalcPlayer[]> {
  const key = JSON.stringify(opts);
  const hit = _cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.data;

  const params = new URLSearchParams({
    isDynasty: String(opts.isDynasty),
    numQbs: String(opts.numQbs ?? 1),
    numTeams: String(opts.numTeams ?? 12),
    ppr: String(opts.ppr ?? 1),
  });
  const url = `${BASE}/values/current?${params.toString()}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    // next.revalidate so Next dedupes within the process.
    next: { revalidate: 60 * 60 * 6 },
  });
  if (!res.ok) throw new Error(`FantasyCalc ${res.status}`);
  const raw = (await res.json()) as FCRawEntry[];
  const maxRaw = raw.reduce((m, r) => Math.max(m, r.value), 0);
  const out: FantasyCalcPlayer[] = raw.map((r) => ({
    id: r.player.id,
    sleeperId: r.player.sleeperId,
    name: r.player.name ?? "",
    position: r.player.position ?? "",
    team: r.player.maybeTeam ?? null,
    value: normalizeValue(r.value, maxRaw),
    rawValue: r.value,
    overallRank: r.overallRank,
    positionRank: r.positionRank,
  }));
  _cache.set(key, { data: out, at: Date.now() });
  return out;
}

/**
 * Build a map from sleeper player_id -> normalized value (0-100).
 * Sleeper IDs on FantasyCalc responses are populated for most players; if
 * the id is missing we fall back to a lowercased name match as a last resort.
 */
export function buildValueLookup(
  values: FantasyCalcPlayer[],
  players: Record<string, { first_name: string; last_name: string; full_name?: string }>,
): Record<string, number> {
  const out: Record<string, number> = {};
  // First pass: sleeperId matches.
  const byId = new Map<string, FantasyCalcPlayer>();
  const byName = new Map<string, FantasyCalcPlayer>();
  for (const v of values) {
    if (v.sleeperId) byId.set(v.sleeperId, v);
    if (v.name) byName.set(v.name.toLowerCase(), v);
  }
  for (const [pid, p] of Object.entries(players)) {
    const direct = byId.get(pid);
    if (direct) {
      out[pid] = direct.value;
      continue;
    }
    const nm = (p.full_name ?? `${p.first_name} ${p.last_name}`).toLowerCase();
    const fallback = byName.get(nm);
    if (fallback) out[pid] = fallback.value;
  }
  return out;
}
