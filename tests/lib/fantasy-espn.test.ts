import { describe, it, expect } from "vitest";
import { _test, espnPid } from "@/lib/fantasy/espn";

const sampleLeague = {
  id: 987654,
  seasonId: 2025,
  scoringPeriodId: 5,
  settings: {
    name: "Dinosaur League",
    size: 10,
    scheduleSettings: {
      matchupPeriodCount: 14,
      playoffTeamCount: 6,
      playoffMatchupPeriodLength: 1,
    },
    rosterSettings: {
      lineupSlotCounts: { "0": 1, "2": 2, "4": 2, "6": 1, "23": 1, "20": 6 },
    },
    scoringSettings: {
      scoringItems: [{ statId: 53, points: 1 }],
    },
    draftSettings: { keeperCount: 0 },
  },
  teams: [
    {
      id: 1,
      abbrev: "BIG",
      name: "Big Rex",
      primaryOwner: "owner-1",
      owners: ["owner-1"],
      record: {
        overall: { wins: 3, losses: 2, ties: 0, pointsFor: 500.5, pointsAgainst: 480 },
      },
      roster: {
        entries: [
          {
            playerId: 4241385,
            lineupSlotId: 0,
            playerPoolEntry: {
              player: {
                id: 4241385,
                fullName: "Jayden Daniels",
                firstName: "Jayden",
                lastName: "Daniels",
                defaultPositionId: 1,
                proTeamId: 28,
                injuryStatus: "ACTIVE",
                stats: [
                  { statSourceId: 0, statSplitTypeId: 1, scoringPeriodId: 5, appliedTotal: 22.4 },
                ],
              },
            },
          },
          {
            playerId: 4426515,
            lineupSlotId: 20,
            playerPoolEntry: {
              player: {
                id: 4426515,
                fullName: "Bijan Robinson",
                firstName: "Bijan",
                lastName: "Robinson",
                defaultPositionId: 2,
                proTeamId: 1,
                injuryStatus: "QUESTIONABLE",
                stats: [
                  { statSourceId: 0, statSplitTypeId: 1, scoringPeriodId: 5, appliedTotal: 18.1 },
                ],
              },
            },
          },
        ],
      },
    },
    {
      id: 2,
      name: "Tiny Tops",
      primaryOwner: "owner-2",
      owners: ["owner-2"],
      record: { overall: { wins: 2, losses: 3, ties: 0, pointsFor: 440, pointsAgainst: 460 } },
      roster: { entries: [] },
    },
  ],
  members: [
    { id: "owner-1", displayName: "Alex" },
    { id: "owner-2", firstName: "Maria", lastName: "Q." },
  ],
  schedule: [
    {
      matchupPeriodId: 5,
      home: {
        teamId: 1,
        totalPoints: 105.3,
        rosterForCurrentScoringPeriod: {
          entries: [
            {
              playerId: 4241385,
              lineupSlotId: 0,
              playerPoolEntry: {
                player: {
                  stats: [
                    { statSourceId: 0, statSplitTypeId: 1, scoringPeriodId: 5, appliedTotal: 22.4 },
                  ],
                },
              },
            },
          ],
        },
      },
      away: { teamId: 2, totalPoints: 98.1, rosterForCurrentScoringPeriod: { entries: [] } },
    },
  ],
};

describe("ESPN translator", () => {
  it("translateLeague maps settings + shape", () => {
    const out = _test.translateLeague(sampleLeague, "2025");
    expect(out.league_id).toBe("987654");
    expect(out.name).toBe("Dinosaur League");
    expect(out.season).toBe("2025");
    expect(out.total_rosters).toBe(10);
    expect(out.settings?.type).toBe(0); // redraft since keeperCount=0
    expect(out.settings?.playoff_teams).toBe(6);
    expect(out.settings?.playoff_week_start).toBe(15);
    expect(out.scoring_settings?.rec).toBe(1);
    expect(out.roster_positions).toContain("QB");
    expect(out.roster_positions).toContain("FLEX");
    expect(out.roster_positions?.filter((p) => p === "BN")).toHaveLength(6);
  });

  it("translateRosters separates starters from bench and prefixes pids", () => {
    const rosters = _test.translateRosters(sampleLeague);
    expect(rosters).toHaveLength(2);
    const t1 = rosters[0];
    expect(t1.roster_id).toBe(1);
    expect(t1.owner_id).toBe("owner-1");
    expect(t1.starters).toEqual([espnPid(4241385)]);
    expect(t1.players).toEqual([espnPid(4241385), espnPid(4426515)]);
    expect(t1.settings.wins).toBe(3);
    expect(t1.settings.fpts).toBe(500.5);
  });

  it("translateUsers uses displayName falling back to first+last", () => {
    const users = _test.translateUsers(sampleLeague);
    expect(users).toHaveLength(2);
    expect(users[0].display_name).toBe("Alex");
    expect(users[1].display_name).toBe("Maria Q.");
    expect(users[0].metadata?.team_name).toBe("Big Rex");
  });

  it("translateMatchups emits one Sleeper-style matchup per side", () => {
    const m = _test.translateMatchups(sampleLeague, 5);
    expect(m).toHaveLength(2);
    expect(m[0].matchup_id).toBe(1);
    expect(m[1].matchup_id).toBe(1);
    expect(m[0].roster_id).toBe(1);
    expect(m[1].roster_id).toBe(2);
    expect(m[0].points).toBeCloseTo(105.3);
    expect(m[0].starters).toEqual([espnPid(4241385)]);
  });

  it("translatePlayers maps position + team abbrs + injury status", () => {
    const p = _test.translatePlayers(sampleLeague);
    const daniels = p[espnPid(4241385)];
    expect(daniels.full_name).toBe("Jayden Daniels");
    expect(daniels.position).toBe("QB");
    expect(daniels.team).toBe("WAS");
    expect(daniels.injury_status).toBeNull();
    const bijan = p[espnPid(4426515)];
    expect(bijan.injury_status).toBe("Questionable");
  });

  it("infers keeper format when keeperCount > 0", () => {
    const keeper = {
      ...sampleLeague,
      settings: {
        ...sampleLeague.settings,
        draftSettings: { keeperCount: 3 },
      },
    };
    const out = _test.translateLeague(keeper, "2025");
    expect(out.settings?.type).toBe(1);
  });
});
