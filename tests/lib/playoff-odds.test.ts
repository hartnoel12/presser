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
