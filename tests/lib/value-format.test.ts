import { describe, it, expect } from "vitest";
import { deriveValueFormat } from "@/lib/letter-mode";
import type { SleeperLeague } from "@/types";

function league(overrides: Partial<SleeperLeague> = {}): SleeperLeague {
  return {
    league_id: "L1",
    name: "Test",
    season: "2026",
    sport: "nfl",
    avatar: null,
    total_rosters: 12,
    ...overrides,
  };
}

describe("deriveValueFormat", () => {
  it("returns sane defaults for a league with no roster/scoring info", () => {
    const out = deriveValueFormat(league());
    expect(out).toMatchObject({
      numQbs: 1,
      superflex: false,
      ppr: 1,
      hasTEP: false,
      tePremiumBonus: 0,
      numTeams: 12,
      isDynasty: false,
    });
  });

  it("detects standard 1QB 3WR full-PPR redraft", () => {
    const out = deriveValueFormat(
      league({
        scoring_settings: { rec: 1 },
        roster_positions: [
          "QB", "RB", "RB", "WR", "WR", "WR", "TE", "FLEX", "K", "DEF",
          "BN", "BN", "BN", "BN", "BN", "BN",
        ],
        settings: { type: 0 },
      }),
    );
    expect(out.numQbs).toBe(1);
    expect(out.superflex).toBe(false);
    expect(out.ppr).toBe(1);
    expect(out.isDynasty).toBe(false);
    expect(out.rosterShape).toContain("1QB");
    expect(out.rosterShape).toContain("3WR");
    expect(out.rosterShape).not.toContain("BN");
  });

  it("detects superflex via SUPER_FLEX roster position", () => {
    const out = deriveValueFormat(
      league({
        roster_positions: [
          "QB", "RB", "RB", "WR", "WR", "TE", "FLEX", "SUPER_FLEX",
          "K", "DEF", "BN",
        ],
      }),
    );
    expect(out.numQbs).toBe(2);
    expect(out.superflex).toBe(true);
    expect(out.rosterShape).toContain("SFLX");
  });

  it("detects superflex via explicit settings.num_qbs", () => {
    const out = deriveValueFormat(
      league({
        settings: { num_qbs: 2, type: 2 },
        roster_positions: ["QB", "RB", "WR", "TE"],
      }),
    );
    expect(out.numQbs).toBe(2);
    expect(out.superflex).toBe(true);
    expect(out.isDynasty).toBe(true);
  });

  it("treats legacy OP slot as superflex", () => {
    const out = deriveValueFormat(
      league({
        roster_positions: ["QB", "RB", "RB", "WR", "WR", "TE", "OP"],
      }),
    );
    expect(out.superflex).toBe(true);
    expect(out.numQbs).toBe(2);
  });

  it("detects TEP via bonus_rec_te", () => {
    const out = deriveValueFormat(
      league({
        scoring_settings: { rec: 1, bonus_rec_te: 0.5 },
      }),
    );
    expect(out.hasTEP).toBe(true);
    expect(out.tePremiumBonus).toBe(0.5);
  });

  it("detects TEP via rec_te_bonus as fallback", () => {
    const out = deriveValueFormat(
      league({
        scoring_settings: { rec: 1, rec_te_bonus: 1.0 },
      }),
    );
    expect(out.hasTEP).toBe(true);
    expect(out.tePremiumBonus).toBe(1.0);
  });

  it("prefers bonus_rec_te over rec_te_bonus when both present", () => {
    const out = deriveValueFormat(
      league({
        scoring_settings: { bonus_rec_te: 0.5, rec_te_bonus: 1.0 },
      }),
    );
    expect(out.tePremiumBonus).toBe(0.5);
  });

  it("rounds half-PPR correctly", () => {
    expect(
      deriveValueFormat(league({ scoring_settings: { rec: 0.5 } })).ppr,
    ).toBe(0.5);
    expect(
      deriveValueFormat(league({ scoring_settings: { rec: 0.4 } })).ppr,
    ).toBe(0.5);
    expect(
      deriveValueFormat(league({ scoring_settings: { rec: 0.7 } })).ppr,
    ).toBe(0.5);
  });

  it("rounds non-PPR correctly", () => {
    expect(
      deriveValueFormat(league({ scoring_settings: { rec: 0 } })).ppr,
    ).toBe(0);
    expect(
      deriveValueFormat(league({ scoring_settings: { rec: 0.1 } })).ppr,
    ).toBe(0);
  });

  it("rounds full-PPR correctly (anything ≥ 0.75)", () => {
    expect(
      deriveValueFormat(league({ scoring_settings: { rec: 1 } })).ppr,
    ).toBe(1);
    expect(
      deriveValueFormat(league({ scoring_settings: { rec: 0.75 } })).ppr,
    ).toBe(1);
  });

  it("excludes BN, IR, TAXI from rosterShape", () => {
    const out = deriveValueFormat(
      league({
        roster_positions: [
          "QB", "RB", "BN", "BN", "IR", "TAXI",
        ],
      }),
    );
    expect(out.rosterShape).not.toContain("BN");
    expect(out.rosterShape).not.toContain("IR");
    expect(out.rosterShape).not.toContain("TAXI");
    expect(out.rosterShape).toContain("1QB");
    expect(out.rosterShape).toContain("1RB");
  });

  it("carries numTeams from total_rosters", () => {
    expect(deriveValueFormat(league({ total_rosters: 10 })).numTeams).toBe(10);
    expect(deriveValueFormat(league({ total_rosters: 14 })).numTeams).toBe(14);
  });

  it("combines dynasty detection with format detail", () => {
    const out = deriveValueFormat(
      league({
        settings: { type: 2 },
        roster_positions: ["QB", "RB", "WR", "SUPER_FLEX", "TE", "FLEX"],
        scoring_settings: { rec: 0.5, bonus_rec_te: 0.5 },
        total_rosters: 12,
      }),
    );
    expect(out).toMatchObject({
      isDynasty: true,
      numQbs: 2,
      superflex: true,
      ppr: 0.5,
      hasTEP: true,
      tePremiumBonus: 0.5,
      numTeams: 12,
    });
    expect(out.rosterShape).toContain("SFLX");
  });
});
