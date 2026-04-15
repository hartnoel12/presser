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
}: SimInput): PlayoffOdds[] {
  const n = snapshots.length;
  if (n === 0 || weeksRemaining <= 0) {
    return snapshots.map((s, i) => ({
      manager: s.manager,
      currentSeed: i + 1,
      playoffPct:
        rankSeed(snapshots, s) <= playoffSlots ? 100 : 0,
      byePct: rankSeed(snapshots, s) <= byeSlots ? 100 : 0,
      cookedPct: rankSeed(snapshots, s) <= playoffSlots ? 0 : 100,
      projectedFinalRecord: { wins: s.wins, losses: s.losses },
    }));
  }

  // League-wide standard deviation: rough — use the spread of PPG among teams.
  const ppgs = snapshots.map((s) => s.pointsPerGame);
  const mean = ppgs.reduce((a, b) => a + b, 0) / ppgs.length;
  const variance =
    ppgs.reduce((acc, x) => acc + (x - mean) ** 2, 0) / ppgs.length;
  const leagueStdev = Math.max(Math.sqrt(variance), 8);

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
      // Sample scores
      const scores = teams.map((t) =>
        randomNormal(snapshots[t.idx].pointsPerGame, leagueStdev),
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
      currentSeed: rankSeed(snapshots, s),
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

function rankSeed(snapshots: TeamSnapshot[], me: TeamSnapshot): number {
  const sorted = [...snapshots].sort(
    (a, b) => b.wins - a.wins || b.pointsFor - a.pointsFor,
  );
  return sorted.indexOf(me) + 1;
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}
