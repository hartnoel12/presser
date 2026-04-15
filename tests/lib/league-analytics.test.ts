import { describe, it, expect } from "vitest";
import {
  buildTeamSnapshots,
  buildWeekNarrative,
  computeStreaks,
  computeRivalries,
  summarizeTransactions,
} from "@/lib/league-analytics";
import type {
  SleeperLeagueUser,
  SleeperMatchup,
  SleeperPlayer,
  SleeperRoster,
  SleeperTransaction,
} from "@/types";

function roster(
  id: number,
  ownerId: string,
  wins: number,
  losses: number,
  fpts: number,
  ties = 0,
  fpts_against = 0,
): SleeperRoster {
  return {
    roster_id: id,
    owner_id: ownerId,
    league_id: "L",
    players: null,
    starters: null,
    settings: { wins, losses, ties, fpts, fpts_against },
  };
}

function u(user_id: string, display_name: string): SleeperLeagueUser {
  return { user_id, display_name, avatar: null };
}

describe("buildTeamSnapshots", () => {
  const rosters = [
    roster(1, "u1", 7, 1, 1000),
    roster(2, "u2", 6, 2, 1100),
    roster(3, "u3", 4, 4, 800),
    roster(4, "u4", 1, 7, 500),
  ];
  const users = [u("u1", "Alex"), u("u2", "Maria"), u("u3", "Sam"), u("u4", "Jake")];

  it("computes points per game", () => {
    const s = buildTeamSnapshots(rosters, users);
    expect(s[0].pointsPerGame).toBe(125);
    expect(s[2].pointsPerGame).toBe(100);
  });

  it("flags top PPG as unlucky when record lags expectation", () => {
    // Maria: highest PPG, but record is 6-2 (lower than Alex's 7-1)
    const s = buildTeamSnapshots(rosters, users);
    const maria = s.find((t) => t.manager === "Maria")!;
    const alex = s.find((t) => t.manager === "Alex")!;
    // Maria's expected W% = 3/3 = 1.0, actual = 0.75 → luck < 0
    expect(maria.luck).toBeLessThan(0);
    // Alex's expected W% < 1.0 but actual = 7/8 = 0.875 → luck > 0
    expect(alex.luck).toBeGreaterThan(0);
  });
});

describe("buildWeekNarrative", () => {
  const teamById = new Map([
    [1, { rosterId: 1, manager: "Alex" }],
    [2, { rosterId: 2, manager: "Maria" }],
    [3, { rosterId: 3, manager: "Sam" }],
    [4, { rosterId: 4, manager: "Jake" }],
  ]);

  const matchups: SleeperMatchup[] = [
    {
      roster_id: 1,
      matchup_id: 1,
      points: 140,
      players: ["p1", "p2", "pbench"],
      starters: ["p1", "p2"],
      starters_points: [70, 70],
      players_points: { p1: 70, p2: 70, pbench: 32 },
    },
    {
      roster_id: 2,
      matchup_id: 1,
      points: 75,
      players: null,
      starters: null,
      starters_points: null,
      players_points: null,
    },
    {
      roster_id: 3,
      matchup_id: 2,
      points: 100.1,
      players: null,
      starters: null,
      starters_points: null,
      players_points: null,
    },
    {
      roster_id: 4,
      matchup_id: 2,
      points: 99.9,
      players: null,
      starters: null,
      starters_points: null,
      players_points: null,
    },
  ];

  it("identifies blowout and nailbiter", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const n = buildWeekNarrative(1, matchups, teamById as any);
    expect(n.blowout?.margin).toBe(65);
    expect(n.nailbiter?.margin).toBeCloseTo(0.2, 1);
  });

  it("blowout + nailbiter tag winner AND loser explicitly (no flipping possible)", () => {
    // Alex (140) blew out Maria (75) → Alex winner, Maria loser
    // Sam (100.1) squeaked past Jake (99.9) → Sam winner, Jake loser
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const n = buildWeekNarrative(1, matchups, teamById as any);
    expect(n.blowout?.winner).toBe("Alex");
    expect(n.blowout?.loser).toBe("Maria");
    expect(n.nailbiter?.winner).toBe("Sam");
    expect(n.nailbiter?.loser).toBe("Jake");
  });

  it("names high scorer and low scorer", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const n = buildWeekNarrative(1, matchups, teamById as any);
    expect(n.highScorer?.manager).toBe("Alex");
    expect(n.lowScorer?.manager).toBe("Maria");
  });

  it("flags bench regrets when a benched player scored 20+", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const n = buildWeekNarrative(1, matchups, teamById as any);
    expect(n.benchRegrets[0]).toMatchObject({
      manager: "Alex",
      benchedPoints: 32,
    });
  });

  it("handles bye weeks (single-roster matchup entries)", () => {
    const withBye: SleeperMatchup[] = [
      ...matchups,
      {
        roster_id: 5,
        matchup_id: 99,
        points: 0,
        players: null,
        starters: null,
        starters_points: null,
        players_points: null,
      },
    ];
    const tb = new Map(teamById);
    tb.set(5, { rosterId: 5, manager: "Bye Boy" });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const n = buildWeekNarrative(1, withBye, tb as any);
    expect(n.byeRosterIds).toContain(5);
    // bye isn't double-counted as a matchup
    expect(n.matchups).toHaveLength(2);
  });
});

describe("computeStreaks", () => {
  it("detects an active 3-game losing streak", () => {
    const snapshots = [
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      { manager: "Jake" } as any,
    ];
    const history = [
      {
        week: 3,
        matchups: [
          {
            home: { manager: "Jake", rosterId: 4, points: 90 },
            away: { manager: "Alex", rosterId: 1, points: 120 },
            margin: 30,
            winner: "away" as const,
          },
        ],
      },
      {
        week: 2,
        matchups: [
          {
            home: { manager: "Sam", rosterId: 3, points: 110 },
            away: { manager: "Jake", rosterId: 4, points: 95 },
            margin: 15,
            winner: "home" as const,
          },
        ],
      },
      {
        week: 1,
        matchups: [
          {
            home: { manager: "Jake", rosterId: 4, points: 80 },
            away: { manager: "Maria", rosterId: 2, points: 100 },
            margin: 20,
            winner: "away" as const,
          },
        ],
      },
    ];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const out = computeStreaks(snapshots, history as any);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ manager: "Jake", type: "loss", length: 3 });
  });

  it("ignores 1-game streaks (< 2 threshold)", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const snapshots = [{ manager: "Alex" } as any];
    const history = [
      {
        week: 1,
        matchups: [
          {
            home: { manager: "Alex", rosterId: 1, points: 100 },
            away: { manager: "Jake", rosterId: 4, points: 80 },
            margin: 20,
            winner: "home" as const,
          },
        ],
      },
    ];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(computeStreaks(snapshots, history as any)).toHaveLength(0);
  });
});

describe("computeRivalries", () => {
  it("tallies head-to-head results between two managers", () => {
    const snapshots = [
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      { manager: "Alex" } as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      { manager: "Maria" } as any,
    ];
    const history = [
      {
        week: 1,
        matchups: [
          {
            home: { manager: "Alex", rosterId: 1, points: 100 },
            away: { manager: "Maria", rosterId: 2, points: 90 },
            margin: 10,
            winner: "home" as const,
          },
        ],
      },
      {
        week: 7,
        matchups: [
          {
            home: { manager: "Maria", rosterId: 2, points: 105 },
            away: { manager: "Alex", rosterId: 1, points: 101 },
            margin: 4,
            winner: "home" as const,
          },
        ],
      },
      {
        week: 10,
        matchups: [
          {
            home: { manager: "Alex", rosterId: 1, points: 120 },
            away: { manager: "Maria", rosterId: 2, points: 110 },
            margin: 10,
            winner: "home" as const,
          },
        ],
      },
    ];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const out = computeRivalries(snapshots, history as any);
    expect(out).toHaveLength(1);
    expect(out[0].aWins + out[0].bWins).toBe(3);
    expect(out[0].lastMeeting?.week).toBe(10);
  });
});

describe("summarizeTransactions", () => {
  const rosters = [roster(1, "u1", 0, 0, 0), roster(2, "u2", 0, 0, 0)];
  const users = [u("u1", "Alex"), u("u2", "Maria")];
  const players: Record<string, SleeperPlayer> = {
    p100: {
      player_id: "p100",
      first_name: "Justin",
      last_name: "Jefferson",
      full_name: "Justin Jefferson",
      team: "MIN",
      position: "WR",
    },
    p101: {
      player_id: "p101",
      first_name: "Puka",
      last_name: "Nacua",
      full_name: "Puka Nacua",
      team: "LAR",
      position: "WR",
    },
  };

  it("pulls out FAAB top spend", () => {
    const txns: SleeperTransaction[] = [
      {
        transaction_id: "t1",
        type: "waiver",
        status: "complete",
        adds: { p100: 1 },
        drops: null,
        roster_ids: [1],
        created: 0,
        settings: { waiver_bid: 42 },
      },
      {
        transaction_id: "t2",
        type: "waiver",
        status: "complete",
        adds: { p101: 2 },
        drops: null,
        roster_ids: [2],
        created: 0,
        settings: { waiver_bid: 18 },
      },
    ];
    const s = summarizeTransactions(txns, rosters, users, players);
    expect(s.topFaabSpend).toMatchObject({ manager: "Alex", amount: 42 });
    expect(s.waivers).toHaveLength(2);
    expect(s.waivers.find((w) => w.player === "Justin Jefferson")).toBeDefined();
  });

  it("parses trades with players mapped to each manager", () => {
    const txns: SleeperTransaction[] = [
      {
        transaction_id: "trade1",
        type: "trade",
        status: "complete",
        adds: { p100: 2, p101: 1 },
        drops: null,
        roster_ids: [1, 2],
        created: 0,
      },
    ];
    const s = summarizeTransactions(txns, rosters, users, players);
    expect(s.trades).toHaveLength(1);
    expect(s.trades[0].playersByManager.Alex).toContain("Puka Nacua");
    expect(s.trades[0].playersByManager.Maria).toContain("Justin Jefferson");
  });

  it("skips failed transactions", () => {
    const txns: SleeperTransaction[] = [
      {
        transaction_id: "t1",
        type: "waiver",
        status: "failed",
        adds: { p100: 1 },
        drops: null,
        roster_ids: [1],
        created: 0,
      },
    ];
    const s = summarizeTransactions(txns, rosters, users, players);
    expect(s.waivers).toHaveLength(0);
  });
});
