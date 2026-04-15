import { describe, it, expect } from "vitest";
import { computePlayoffOdds } from "@/lib/playoff-odds";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
import type { TeamSnapshot } from "@/lib/league-analytics";

function team(
  manager: string,
  wins: number,
  losses: number,
  ppg: number,
  pointsFor?: number,
): TeamSnapshot {
  return {
    rosterId: 0,
    ownerId: manager,
    manager,
    wins,
    losses,
    ties: 0,
    pointsFor: pointsFor ?? wins * ppg + losses * ppg,
    pointsAgainst: 0,
    pointsPerGame: ppg,
    expectedWinPct: 0,
    luck: 0,
  };
}

describe("computePlayoffOdds", () => {
  it("locks in 100% for a team that's already clinched on zero remaining weeks", () => {
    const snapshots = [
      team("A", 12, 0, 130),
      team("B", 10, 2, 125),
      team("C", 8, 4, 120),
      team("D", 7, 5, 118),
      team("E", 6, 6, 110),
      team("F", 5, 7, 108),
      team("G", 4, 8, 105),
      team("H", 0, 12, 80),
    ];
    const odds = computePlayoffOdds({
      snapshots,
      weeksRemaining: 0,
      playoffSlots: 6,
      iterations: 100,
    });
    const a = odds.find((o) => o.manager === "A")!;
    const h = odds.find((o) => o.manager === "H")!;
    expect(a.playoffPct).toBe(100);
    expect(h.playoffPct).toBe(0);
  });

  it("returns probabilities between 0 and 100 for mid-season teams", () => {
    const snapshots = [
      team("A", 4, 2, 130),
      team("B", 4, 2, 110),
      team("C", 3, 3, 125),
      team("D", 3, 3, 115),
      team("E", 2, 4, 120),
      team("F", 2, 4, 100),
    ];
    const odds = computePlayoffOdds({
      snapshots,
      weeksRemaining: 8,
      playoffSlots: 4,
      iterations: 200,
    });
    for (const o of odds) {
      expect(o.playoffPct).toBeGreaterThanOrEqual(0);
      expect(o.playoffPct).toBeLessThanOrEqual(100);
      expect(o.cookedPct + o.playoffPct).toBeCloseTo(100, 0);
    }
  });

  it("higher PPG team has higher playoff odds than lower PPG team with same record", () => {
    const snapshots = [
      team("Strong", 3, 3, 130),
      team("Weak", 3, 3, 100),
      team("Lock", 6, 0, 140),
      team("Loser", 0, 6, 80),
    ];
    const odds = computePlayoffOdds({
      snapshots,
      weeksRemaining: 8,
      playoffSlots: 2,
      iterations: 500,
    });
    const strong = odds.find((o) => o.manager === "Strong")!;
    const weak = odds.find((o) => o.manager === "Weak")!;
    expect(strong.playoffPct).toBeGreaterThan(weak.playoffPct);
  });
});

describe("computePlayoffOdds — preseason strength signal", () => {
  // All teams are 0-0 / 0 points (Week 1 preview). Without a strength
  // hint the seeds would be arbitrary (input-order alphabetical after
  // the deterministic sort).
  const preseasonSnapshots = [
    team("alex", 0, 0, 0, 0),
    team("bo", 0, 0, 0, 0),
    team("cass", 0, 0, 0, 0),
    team("dana", 0, 0, 0, 0),
    team("eli", 0, 0, 0, 0),
    team("flo", 0, 0, 0, 0),
  ];

  it("seeds by preseasonStrength when all teams are 0-0/0pts", () => {
    const odds = computePlayoffOdds({
      snapshots: preseasonSnapshots,
      weeksRemaining: 13,
      playoffSlots: 4,
      iterations: 100,
      preseasonStrength: {
        // cass has the best roster → should be seed 1
        alex: 100,
        bo: 80,
        cass: 500,
        dana: 40,
        eli: 20,
        flo: 300,
      },
    });
    const cass = odds.find((o) => o.manager === "cass")!;
    const flo = odds.find((o) => o.manager === "flo")!;
    const eli = odds.find((o) => o.manager === "eli")!;
    expect(cass.currentSeed).toBe(1);
    expect(flo.currentSeed).toBe(2);
    expect(eli.currentSeed).toBe(6);
  });

  it("stronger preseason rosters get higher playoff odds", () => {
    const odds = computePlayoffOdds({
      snapshots: preseasonSnapshots,
      weeksRemaining: 13,
      playoffSlots: 4,
      iterations: 600,
      preseasonStrength: {
        alex: 100,
        bo: 100,
        cass: 700, // clearly best
        dana: 100,
        eli: 100,
        flo: 0, // clearly worst
      },
    });
    const cass = odds.find((o) => o.manager === "cass")!;
    const flo = odds.find((o) => o.manager === "flo")!;
    expect(cass.playoffPct).toBeGreaterThan(flo.playoffPct);
    // Meaningful gap, not just noise
    expect(cass.playoffPct - flo.playoffPct).toBeGreaterThan(15);
  });

  it("IGNORES preseasonStrength once games have been played (in-season)", () => {
    // One team has a real record — we're no longer in preseason. The
    // strength hint should have zero effect on seeding; wins dominate.
    const snapshots = [
      team("winner", 8, 0, 130),
      team("loser", 0, 8, 80),
    ];
    const odds = computePlayoffOdds({
      snapshots,
      weeksRemaining: 6,
      playoffSlots: 1,
      iterations: 200,
      preseasonStrength: {
        winner: 0, // tell it winner has the "worst" preseason
        loser: 999, // and loser has the "best"
      },
    });
    const winner = odds.find((o) => o.manager === "winner")!;
    const loser = odds.find((o) => o.manager === "loser")!;
    expect(winner.currentSeed).toBe(1);
    expect(loser.currentSeed).toBe(2);
    expect(winner.playoffPct).toBeGreaterThan(loser.playoffPct);
  });

  it("without preseasonStrength, preview-mode seeds fall back to input order", () => {
    const odds = computePlayoffOdds({
      snapshots: preseasonSnapshots,
      weeksRemaining: 13,
      playoffSlots: 4,
      iterations: 100,
    });
    // No strength = arbitrary but deterministic (stable sort preserves input order)
    expect(odds[0].currentSeed).toBe(1);
    expect(odds[5].currentSeed).toBe(6);
  });
});
