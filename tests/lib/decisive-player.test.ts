import { describe, it, expect } from "vitest";
import { buildWeekNarrative } from "@/lib/league-analytics";
import type { SleeperMatchup, SleeperPlayer } from "@/types";

const players: Record<string, SleeperPlayer> = {
  daniels: {
    player_id: "daniels",
    first_name: "Jayden",
    last_name: "Daniels",
    full_name: "Jayden Daniels",
    team: "WAS",
    position: "QB",
  },
  bijan: {
    player_id: "bijan",
    first_name: "Bijan",
    last_name: "Robinson",
    full_name: "Bijan Robinson",
    team: "ATL",
    position: "RB",
  },
  puka: {
    player_id: "puka",
    first_name: "Puka",
    last_name: "Nacua",
    full_name: "Puka Nacua",
    team: "LAR",
    position: "WR",
  },
  tank: {
    player_id: "tank",
    first_name: "Tank",
    last_name: "Dell",
    full_name: "Tank Dell",
    team: "HOU",
    position: "WR",
  },
};

const teamById = new Map([
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [1, { rosterId: 1, manager: "Alex" } as any],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [2, { rosterId: 2, manager: "Maria" } as any],
]);

describe("buildWeekNarrative — decisive player + hero", () => {
  it("identifies the kneel-down QB as the decisive player", () => {
    const matchups: SleeperMatchup[] = [
      {
        roster_id: 1,
        matchup_id: 1,
        points: 121.3,
        starters: ["bijan"],
        starters_points: [31.4],
        players: ["bijan"],
        players_points: { bijan: 31.4 },
      },
      {
        roster_id: 2,
        matchup_id: 1,
        points: 121.0,
        starters: ["daniels", "puka"],
        starters_points: [-0.1, 25],
        players: ["daniels", "puka"],
        players_points: { daniels: -0.1, puka: 25 },
      },
    ];
    const n = buildWeekNarrative(1, matchups, teamById, players);
    const m = n.matchups[0];
    expect(m.winner).toBe("home");
    expect(m.margin).toBeCloseTo(0.3, 1);
    expect(m.razorThin).toBe(true);
    expect(m.decisivePlayer?.manager).toBe("Maria");
    expect(m.decisivePlayer?.player.playerName).toBe("Jayden Daniels");
  });

  it("identifies the hero on the winning side", () => {
    const matchups: SleeperMatchup[] = [
      {
        roster_id: 1,
        matchup_id: 1,
        points: 121.3,
        starters: ["bijan"],
        starters_points: [31.4],
        players: ["bijan"],
        players_points: { bijan: 31.4 },
      },
      {
        roster_id: 2,
        matchup_id: 1,
        points: 100.0,
        starters: ["puka"],
        starters_points: [25],
        players: ["puka"],
        players_points: { puka: 25 },
      },
    ];
    const n = buildWeekNarrative(1, matchups, teamById, players);
    const m = n.matchups[0];
    expect(m.hero?.manager).toBe("Alex");
    expect(m.hero?.player.playerName).toBe("Bijan Robinson");
  });

  it("flags coulda-won when bench player at same position would've flipped result", () => {
    const matchups: SleeperMatchup[] = [
      {
        roster_id: 1,
        matchup_id: 1,
        points: 100,
        starters: ["bijan"],
        starters_points: [25],
        players: ["bijan"],
        players_points: { bijan: 25 },
      },
      {
        roster_id: 2,
        matchup_id: 1,
        points: 95,
        starters: ["tank"],
        starters_points: [3],
        players: ["tank", "puka"],
        players_points: { tank: 3, puka: 25 },
      },
    ];
    const n = buildWeekNarrative(1, matchups, teamById, players);
    const m = n.matchups[0];
    expect(m.couldaWon?.manager).toBe("Maria");
    expect(m.couldaWon?.benchIn.playerName).toBe("Puka Nacua");
    expect(m.couldaWon?.starterOut.playerName).toBe("Tank Dell");
    expect(m.couldaWon?.pointsGained).toBeCloseTo(22, 0);
  });

  it("razorThin is false for non-close games", () => {
    const matchups: SleeperMatchup[] = [
      {
        roster_id: 1,
        matchup_id: 1,
        points: 140,
        starters: [],
        starters_points: [],
        players: [],
        players_points: {},
      },
      {
        roster_id: 2,
        matchup_id: 1,
        points: 80,
        starters: [],
        starters_points: [],
        players: [],
        players_points: {},
      },
    ];
    const n = buildWeekNarrative(1, matchups, teamById, players);
    expect(n.matchups[0].razorThin).toBe(false);
  });
});
