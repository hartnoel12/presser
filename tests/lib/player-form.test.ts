import { describe, it, expect } from "vitest";
import {
  summarizePlayerForm,
  computeDefenseVsPosition,
} from "@/lib/player-form";
import type { PlayerStatLine } from "@/lib/sleeper";

describe("summarizePlayerForm", () => {
  it("averages carries + rush yards for an RB", () => {
    const recent: PlayerStatLine[] = [
      { rush_att: 22, rush_yd: 104, rec: 3, pts_ppr: 18.4 },
      { rush_att: 19, rush_yd: 80, rec: 2, pts_ppr: 12.0 },
      { rush_att: 25, rush_yd: 110, rec: 4, pts_ppr: 21.0 },
    ];
    const season = [...recent, { rush_att: 15, rush_yd: 60, pts_ppr: 10 }];
    const form = summarizePlayerForm(recent, season, "RB");
    expect(form.lastN.games).toBe(3);
    expect(form.lastN.carries).toBe(22);
    expect(form.lastN.rushYds).toBeCloseTo(98, 0);
    expect(form.note).toMatch(/touches/i);
  });

  it("builds a QB-specific note", () => {
    const form = summarizePlayerForm(
      [
        { pass_yd: 280, pass_td: 2, rush_yd: 20, pts_ppr: 22 },
        { pass_yd: 300, pass_td: 3, rush_yd: 18, pts_ppr: 26 },
      ],
      [],
      "QB",
    );
    expect(form.note).toMatch(/pass yds/);
  });

  it("sets trend 'up' when recent PPR exceeds season by 2.5+", () => {
    const recent: PlayerStatLine[] = [
      { pts_ppr: 25 },
      { pts_ppr: 26 },
      { pts_ppr: 24 },
    ];
    const season: PlayerStatLine[] = [
      { pts_ppr: 12 },
      { pts_ppr: 14 },
      { pts_ppr: 15 },
      { pts_ppr: 13 },
      { pts_ppr: 25 },
      { pts_ppr: 26 },
      { pts_ppr: 24 },
    ];
    const form = summarizePlayerForm(recent, season, "WR");
    expect(form.trend).toBe("up");
  });

  it("sets trend 'down' when recent PPR is 2.5+ below season", () => {
    const recent: PlayerStatLine[] = [{ pts_ppr: 4 }, { pts_ppr: 5 }];
    const season: PlayerStatLine[] = [
      { pts_ppr: 22 },
      { pts_ppr: 20 },
      { pts_ppr: 18 },
      { pts_ppr: 4 },
      { pts_ppr: 5 },
    ];
    const form = summarizePlayerForm(recent, season, "WR");
    expect(form.trend).toBe("down");
  });

  it("handles a player with no recent data", () => {
    const form = summarizePlayerForm([], [{ pts_ppr: 10 }], "WR");
    expect(form.lastN.games).toBe(0);
    expect(form.note).toBeUndefined();
  });
});

describe("computeDefenseVsPosition", () => {
  it("ranks defenses by fantasy points allowed per position", () => {
    // Simple 4-team league: WAS, BAL, SF, CLE. WR players on each.
    const players = {
      wr1: { team: "PHI", position: "WR" },
      wr2: { team: "CIN", position: "WR" },
      wr3: { team: "KC", position: "WR" },
      wr4: { team: "BUF", position: "WR" },
    };
    const weeks = [
      {
        stats: { wr1: { pts_ppr: 30 }, wr2: { pts_ppr: 22 }, wr3: { pts_ppr: 8 }, wr4: { pts_ppr: 10 } },
        opponentByTeam: { PHI: "WAS", CIN: "BAL", KC: "SF", BUF: "CLE" },
      },
      {
        stats: { wr1: { pts_ppr: 28 }, wr2: { pts_ppr: 20 }, wr3: { pts_ppr: 6 }, wr4: { pts_ppr: 12 } },
        opponentByTeam: { PHI: "WAS", CIN: "BAL", KC: "SF", BUF: "CLE" },
      },
    ];
    const dvp = computeDefenseVsPosition(weeks, players, ["WR"]);
    const was = dvp.lookup("WAS", "WR");
    const sf = dvp.lookup("SF", "WR");
    expect(was?.fantasyPointsAllowed).toBe(29);
    expect(sf?.fantasyPointsAllowed).toBe(7);
    // SF allows fewest → rank 1; WAS allows most → rank 4
    expect(sf?.rank).toBe(1);
    expect(was?.rank).toBe(4);
    expect(was?.of).toBe(4);
  });

  it("ignores players without team or opponent data", () => {
    const dvp = computeDefenseVsPosition(
      [{ stats: { p1: { pts_ppr: 50 } }, opponentByTeam: {} }],
      { p1: { team: "PHI", position: "WR" } },
    );
    expect(dvp.rows).toHaveLength(0);
  });

  it("uses pts_half_ppr as fallback when pts_ppr is absent", () => {
    const dvp = computeDefenseVsPosition(
      [
        {
          stats: { p1: { pts_half_ppr: 20 } },
          opponentByTeam: { PHI: "WAS" },
        },
      ],
      { p1: { team: "PHI", position: "WR" } },
    );
    expect(dvp.lookup("WAS", "WR")?.fantasyPointsAllowed).toBe(20);
  });
});
