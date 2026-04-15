import { describe, it, expect } from "vitest";
import { computeRosterTips } from "@/lib/roster-tips";
import type { SleeperPlayer } from "@/types";

function p(
  id: string,
  overrides: Partial<SleeperPlayer> = {},
): [string, SleeperPlayer] {
  return [
    id,
    {
      player_id: id,
      first_name: id,
      last_name: "Player",
      full_name: `${id} Player`,
      team: "KC",
      position: "WR",
      injury_status: null,
      ...overrides,
    },
  ];
}

describe("computeRosterTips", () => {
  it("flags an injured starter and suggests the best healthy bench option at same position", () => {
    const players = Object.fromEntries([
      p("starter-wr", { position: "WR", injury_status: "Out" }),
      p("bench-wr-a", { position: "WR" }),
      p("bench-wr-b", { position: "WR" }),
      p("bench-qb", { position: "QB" }),
    ]);
    const tips = computeRosterTips({
      starters: ["starter-wr"],
      bench: ["bench-wr-a", "bench-wr-b", "bench-qb"],
      lineupSlots: ["WR"],
      players,
      projByPid: {
        "starter-wr": 0,
        "bench-wr-a": 6,
        "bench-wr-b": 11,
        "bench-qb": 22,
      },
    });
    expect(tips).toHaveLength(1);
    expect(tips[0].kind).toBe("injured_starter");
    if (tips[0].kind !== "injured_starter") throw new Error();
    expect(tips[0].replacement?.pid).toBe("bench-wr-b");
  });

  it("flags a suboptimal start when a healthy bench player beats starter by >3 pts", () => {
    const players = Object.fromEntries([
      p("starter-rb", { position: "RB" }),
      p("bench-rb", { position: "RB" }),
    ]);
    const tips = computeRosterTips({
      starters: ["starter-rb"],
      bench: ["bench-rb"],
      lineupSlots: ["RB"],
      players,
      projByPid: { "starter-rb": 5, "bench-rb": 15 },
    });
    expect(tips).toHaveLength(1);
    expect(tips[0].kind).toBe("suboptimal_start");
    if (tips[0].kind !== "suboptimal_start") throw new Error();
    expect(tips[0].deltaProjPts).toBeCloseTo(10);
  });

  it("does not flag marginal swaps within 3 pts", () => {
    const players = Object.fromEntries([
      p("starter-rb", { position: "RB" }),
      p("bench-rb", { position: "RB" }),
    ]);
    const tips = computeRosterTips({
      starters: ["starter-rb"],
      bench: ["bench-rb"],
      lineupSlots: ["RB"],
      players,
      projByPid: { "starter-rb": 10, "bench-rb": 12 },
    });
    expect(tips).toHaveLength(0);
  });

  it("respects FLEX position eligibility", () => {
    const players = Object.fromEntries([
      p("starter-flex", { position: "RB" }),
      p("bench-wr", { position: "WR" }),
      p("bench-qb", { position: "QB" }),
    ]);
    const tips = computeRosterTips({
      starters: ["starter-flex"],
      bench: ["bench-wr", "bench-qb"],
      lineupSlots: ["FLEX"],
      players,
      projByPid: {
        "starter-flex": 2,
        "bench-wr": 15,
        "bench-qb": 30,
      },
    });
    expect(tips).toHaveLength(1);
    if (tips[0].kind !== "suboptimal_start") throw new Error();
    // QB not FLEX-eligible; WR wins even though QB projects higher.
    expect(tips[0].replacement.pid).toBe("bench-wr");
  });

  it("caps total tips at 3", () => {
    const players: Record<string, SleeperPlayer> = {};
    const starters: string[] = [];
    const bench: string[] = [];
    const proj: Record<string, number> = {};
    for (let i = 0; i < 6; i++) {
      const sid = `s${i}`;
      const bid = `b${i}`;
      starters.push(sid);
      bench.push(bid);
      Object.assign(players, Object.fromEntries([p(sid, { position: "WR" })]));
      Object.assign(players, Object.fromEntries([p(bid, { position: "WR" })]));
      proj[sid] = 1;
      proj[bid] = 20;
    }
    const tips = computeRosterTips({
      starters,
      bench,
      lineupSlots: Array(6).fill("WR"),
      players,
      projByPid: proj,
    });
    expect(tips.length).toBeLessThanOrEqual(3);
  });

  it("does not suggest an injured bench player as replacement", () => {
    const players = Object.fromEntries([
      p("starter-wr", { position: "WR", injury_status: "Out" }),
      p("bench-wr-inj", { position: "WR", injury_status: "IR" }),
      p("bench-wr-ok", { position: "WR" }),
    ]);
    const tips = computeRosterTips({
      starters: ["starter-wr"],
      bench: ["bench-wr-inj", "bench-wr-ok"],
      lineupSlots: ["WR"],
      players,
      projByPid: {
        "starter-wr": 0,
        "bench-wr-inj": 30,
        "bench-wr-ok": 5,
      },
    });
    expect(tips).toHaveLength(1);
    if (tips[0].kind !== "injured_starter") throw new Error();
    expect(tips[0].replacement?.pid).toBe("bench-wr-ok");
  });
});
