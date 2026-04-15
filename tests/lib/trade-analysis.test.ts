import { describe, it, expect } from "vitest";
import { summarizeTransactions } from "@/lib/league-analytics";
import type {
  SleeperLeagueUser,
  SleeperPlayer,
  SleeperRoster,
  SleeperTransaction,
} from "@/types";

const users: SleeperLeagueUser[] = [
  { user_id: "u1", display_name: "Alex", avatar: null },
  { user_id: "u2", display_name: "Maria", avatar: null },
];

function roster(id: number, owner: string): SleeperRoster {
  return {
    roster_id: id,
    owner_id: owner,
    league_id: "L",
    players: null,
    starters: null,
    settings: { wins: 0, losses: 0, ties: 0, fpts: 0 },
  };
}
const rosters = [roster(1, "u1"), roster(2, "u2")];

const players: Record<string, SleeperPlayer> = {
  puka: {
    player_id: "puka",
    first_name: "Puka",
    last_name: "Nacua",
    full_name: "Puka Nacua",
    team: "LAR",
    position: "WR",
  },
  bijan: {
    player_id: "bijan",
    first_name: "Bijan",
    last_name: "Robinson",
    full_name: "Bijan Robinson",
    team: "ATL",
    position: "RB",
  },
  kamara: {
    player_id: "kamara",
    first_name: "Alvin",
    last_name: "Kamara",
    full_name: "Alvin Kamara",
    team: "NO",
    position: "RB",
  },
};

function trade(addsRosterByPlayer: Record<string, number>): SleeperTransaction {
  return {
    transaction_id: "t1",
    type: "trade",
    status: "complete",
    adds: addsRosterByPlayer,
    drops: null,
    roster_ids: Object.values(addsRosterByPlayer).filter(
      (v, i, arr) => arr.indexOf(v) === i,
    ),
    created: 0,
  };
}

describe("summarizeTransactions trade valuation", () => {
  it("omits value data when no recent stats provided", () => {
    const summary = summarizeTransactions(
      [trade({ puka: 1, bijan: 2 })],
      rosters,
      users,
      players,
    );
    expect(summary.trades).toHaveLength(1);
    expect(summary.trades[0].recentValueByManager).toBeUndefined();
    expect(summary.trades[0].verdict).toBeUndefined();
  });

  it("flags 'lopsided' when one side has ≥2x recent PPR of the other", () => {
    // Alex receives Puka (huge), Maria receives Kamara (bust)
    const recent = [
      { puka: { pts_ppr: 22 }, kamara: { pts_ppr: 4 } },
      { puka: { pts_ppr: 28 }, kamara: { pts_ppr: 6 } },
    ];
    const summary = summarizeTransactions(
      [trade({ puka: 1, kamara: 2 })],
      rosters,
      users,
      players,
      recent,
    );
    expect(summary.trades[0].verdict).toBe("lopsided");
    expect(summary.trades[0].recentValueByManager!.Alex).toBeCloseTo(50, 0);
    expect(summary.trades[0].recentValueByManager!.Maria).toBeCloseTo(10, 0);
  });

  it("flags 'fair' when sides are within 30%", () => {
    const recent = [{ puka: { pts_ppr: 20 }, bijan: { pts_ppr: 22 } }];
    const summary = summarizeTransactions(
      [trade({ puka: 1, bijan: 2 })],
      rosters,
      users,
      players,
      recent,
    );
    expect(summary.trades[0].verdict).toBe("fair");
  });

  it("flags 'wait_and_see' when ratio is between 1.3x and 2x", () => {
    const recent = [{ puka: { pts_ppr: 30 }, bijan: { pts_ppr: 20 } }];
    const summary = summarizeTransactions(
      [trade({ puka: 1, bijan: 2 })],
      rosters,
      users,
      players,
      recent,
    );
    expect(summary.trades[0].verdict).toBe("wait_and_see");
  });

  it("handles multi-player sides by summing", () => {
    // Maria receives BOTH Bijan and Kamara; Alex receives just Puka.
    const recent = [
      { puka: { pts_ppr: 25 }, bijan: { pts_ppr: 20 }, kamara: { pts_ppr: 10 } },
    ];
    const summary = summarizeTransactions(
      [trade({ puka: 1, bijan: 2, kamara: 2 })],
      rosters,
      users,
      players,
      recent,
    );
    const value = summary.trades[0].recentValueByManager!;
    expect(value.Alex).toBe(25);
    expect(value.Maria).toBe(30);
    expect(summary.trades[0].verdict).toBe("fair");
  });
});
