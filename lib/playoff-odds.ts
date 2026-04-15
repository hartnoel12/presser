import type { TeamSnapshot } from "./league-analytics";

export type PlayoffOdds = {
  manager: string;
  currentSeed: number;
  playoffPct: number;
  byePct: number;
  cookedPct: number; // probability of NOT making playoffs
  projectedFinalRecord: { wins: number; losses: number };
};

type SimInput = {
  snapshots: TeamSnapshot[];
  weeksRemaining: number;
  playoffSlots: number;
  byeSlots?: number;
  iterations?: number;
  /**
   * Optional preseason-strength signal, keyed by manager name. When supplied
   * AND all teams are 0-0 / 0 points (preview mode), it drives both the
   * seeding tiebreaker and a PPG bias in the simulator, so odds line up
   * with roster quality instead of arbitrary Sleeper roster order.
   * In-season (once any team has games played) this input is IGNORED, so
   * regular-season behavior is unchanged.
   */
  preseasonStrength?: Record<string, number>;
};

// Simple Box-Muller for normal samples. Pure JS, no deps.
function randomNormal(mean: number, stdev: number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  return mean + stdev * z;
}

/**
 * Estimate per-team playoff probability via Monte Carlo. Each remaining week
 * is simulated by sampling each team's score from N(ppg, leagueStdev) and
 * pairing the top half vs bottom half by current standing (a heuristic — we
 * don't have the true remaining schedule). Cheap, but the relative odds are
 * meaningful.
 */
export function computePlayoffOdds({
  snapshots,
  weeksRemaining,
  playoffSlots,
  byeSlots = 2,
  iterations = 1000,
  preseasonStrength,
}: SimInput): PlayoffOdds[] {
  const n = snapshots.length;

  // Is this the preseason (Week 1, nothing played)? Only then does the
  // preseason strength signal activate — otherwise live W-L/PPG is truth.
  const isPreseason =
    n > 0 &&
    snapshots.every(
      (s) => (s.wins + s.losses + (s.ties ?? 0)) === 0 && s.pointsFor === 0,
    );
  const strengthLookup =
    isPreseason && preseasonStrength ? preseasonStrength : undefined;

  if (n === 0 || weeksRemaining <= 0) {
    return snapshots.map((s, i) => ({
      manager: s.manager,
      currentSeed: i + 1,
      playoffPct:
        rankSeed(snapshots, s, strengthLookup) <= playoffSlots ? 100 : 0,
      byePct: rankSeed(snapshots, s, strengthLookup) <= byeSlots ? 100 : 0,
      cookedPct:
        rankSeed(snapshots, s, strengthLookup) <= playoffSlots ? 0 : 100,
      projectedFinalRecord: { wins: s.wins, losses: s.losses },
    }));
  }

  // League-wide standard deviation: rough — use the spread of PPG among teams.
  const ppgs = snapshots.map((s) => s.pointsPerGame);
  const mean = ppgs.reduce((a, b) => a + b, 0) / ppgs.length;
  const variance =
    ppgs.reduce((acc, x) => acc + (x - mean) ** 2, 0) / ppgs.length;
  const leagueStdev = Math.max(Math.sqrt(variance), 8);

  // Preseason PPG bias: blend a league-typical baseline with roster strength.
  // Only in preseason (else we'd corrupt live W-L driven odds).
  const strengthVals = strengthLookup
    ? snapshots.map((s) => strengthLookup[s.manager] ?? 0)
    : [];
  const strengthMean = strengthVals.length
    ? strengthVals.reduce((a, b) => a + b, 0) / strengthVals.length
    : 0;
  const strengthStdev = strengthVals.length
    ? Math.sqrt(
        strengthVals.reduce((acc, x) => acc + (x - strengthMean) ** 2, 0) /
          strengthVals.length,
      )
    : 0;
  // Typical NFL fantasy PPG ~110 — sensible baseline for preseason sims.
  const LEAGUE_TYPICAL_PPG = 110;
  // Coefficient: how much 1 stdev of roster strength moves PPG.
  const STRENGTH_PPG_COEF = 8;
  function baselinePpg(idx: number): number {
    const s = snapshots[idx];
    if (!strengthLookup || strengthStdev === 0) return s.pointsPerGame;
    const z = ((strengthLookup[s.manager] ?? 0) - strengthMean) / strengthStdev;
    return LEAGUE_TYPICAL_PPG + z * STRENGTH_PPG_COEF;
  }

  type Sim = { idx: number; wins: number; pointsFor: number };
  const playoffCounts = new Array(n).fill(0);
  const byeCounts = new Array(n).fill(0);
  const finalWinsTotals = new Array(n).fill(0);

  for (let iter = 0; iter < iterations; iter++) {
    const teams: Sim[] = snapshots.map((s, idx) => ({
      idx,
      wins: s.wins,
      pointsFor: s.pointsFor,
    }));

    for (let w = 0; w < weeksRemaining; w++) {
      // Sample scores from baseline PPG (strength-adjusted in preseason).
      const scores = teams.map((t) =>
        randomNormal(baselinePpg(t.idx), leagueStdev),
      );
      // Pair by current win count: 1 vs n, 2 vs n-1, etc.
      const order = [...teams.keys()].sort(
        (i, j) => teams[j].wins - teams[i].wins,
      );
      const half = Math.floor(order.length / 2);
      for (let i = 0; i < half; i++) {
        const ai = order[i];
        const bi = order[order.length - 1 - i];
        if (scores[ai] >= scores[bi]) teams[ai].wins += 1;
        else teams[bi].wins += 1;
        teams[ai].pointsFor += scores[ai];
        teams[bi].pointsFor += scores[bi];
      }
    }

    // Rank by wins, then total points
    const seeded = [...teams].sort(
      (a, b) => b.wins - a.wins || b.pointsFor - a.pointsFor,
    );
    for (let seed = 0; seed < seeded.length; seed++) {
      const idx = seeded[seed].idx;
      if (seed < playoffSlots) playoffCounts[idx] += 1;
      if (seed < byeSlots) byeCounts[idx] += 1;
      finalWinsTotals[idx] += seeded[seed].wins;
    }
  }

  return snapshots.map((s, idx) => {
    const playoffPct = (100 * playoffCounts[idx]) / iterations;
    const byePct = (100 * byeCounts[idx]) / iterations;
    return {
      manager: s.manager,
      currentSeed: rankSeed(snapshots, s, strengthLookup),
      playoffPct: round(playoffPct),
      byePct: round(byePct),
      cookedPct: round(100 - playoffPct),
      projectedFinalRecord: {
        wins: Math.round(finalWinsTotals[idx] / iterations),
        losses:
          Math.round(
            (s.wins +
              s.losses +
              weeksRemaining -
              finalWinsTotals[idx] / iterations) *
              10,
          ) / 10,
      },
    };
  });
}

/**
 * Rank 1..N. Primary sort by wins desc, then pointsFor desc. In preseason
 * (all teams tied at 0-0/0), an optional strength lookup breaks the tie —
 * otherwise input order is preserved (arbitrary but deterministic).
 */
function rankSeed(
  snapshots: TeamSnapshot[],
  me: TeamSnapshot,
  strength?: Record<string, number>,
): number {
  const sorted = [...snapshots].sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.pointsFor !== a.pointsFor) return b.pointsFor - a.pointsFor;
    if (strength) {
      return (strength[b.manager] ?? 0) - (strength[a.manager] ?? 0);
    }
    return 0;
  });
  return sorted.indexOf(me) + 1;
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}
