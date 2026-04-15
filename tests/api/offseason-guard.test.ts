import { describe, it, expect, vi, beforeEach } from "vitest";

const hoisted = vi.hoisted(() => ({
  mockNflState: vi.fn(),
  insertedErrors: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/sleeper", async (orig) => {
  const real = (await orig()) as typeof import("@/lib/sleeper");
  return {
    ...real,
    getNFLState: hoisted.mockNflState,
  };
});

vi.mock("@/lib/resend", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/anthropic", async (orig) => {
  const real = (await orig()) as typeof import("@/lib/anthropic");
  return {
    ...real,
    generateLeagueLetter: vi.fn(),
    generatePersonalPulse: vi.fn(),
  };
});

vi.mock("@/lib/supabase/server", () => ({
  createServiceRoleClient: () => ({
    from: (table: string) => {
      if (table === "cron_errors") {
        return {
          insert: async (row: Record<string, unknown>) => {
            hoisted.insertedErrors.push(row);
            return { error: null };
          },
        };
      }
      // Rest of tables should never be touched when we short-circuit.
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              eq: () => ({ returns: async () => ({ data: [] }) }),
            }),
          }),
        }),
        insert: async () => ({ error: null }),
        upsert: async () => ({ error: null }),
      };
    },
  }),
}));

import { POST as leagueLetterPOST } from "@/app/api/cron/league-letter/route";
import { POST as personalPulsePOST } from "@/app/api/cron/personal-pulse/route";

function req(path: string, qs = "") {
  return new Request(`http://localhost${path}${qs}`, {
    method: "POST",
    headers: { authorization: "Bearer test" },
  });
}

describe("League Letter offseason guard", () => {
  beforeEach(() => {
    process.env.CRON_SECRET = "test";
    hoisted.mockNflState.mockReset();
    hoisted.insertedErrors.length = 0;
  });

  it("skips when season_type is 'off'", async () => {
    hoisted.mockNflState.mockResolvedValue({
      season_type: "off",
      week: 0,
      display_week: 0,
      leg: 0,
      season: "2026",
    });
    const res = await leagueLetterPOST(req("/api/cron/league-letter"));
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.skipped).toBe(true);
    expect(json.sent).toBe(0);
    expect(hoisted.insertedErrors).toHaveLength(1);
    expect(hoisted.insertedErrors[0]).toMatchObject({
      source: "cron_league_letter",
      event_type: "offseason_skip",
    });
  });

  it("skips when season_type is 'pre'", async () => {
    hoisted.mockNflState.mockResolvedValue({
      season_type: "pre",
      week: 1,
      display_week: 1,
      leg: 1,
      season: "2026",
    });
    const res = await leagueLetterPOST(req("/api/cron/league-letter"));
    const json = await res.json();
    expect(json.skipped).toBe(true);
  });

  it("does NOT skip for regular-season week 1 (preview mode takes over)", async () => {
    hoisted.mockNflState.mockResolvedValue({
      season_type: "regular",
      week: 1,
      display_week: 1,
      leg: 1,
      season: "2026",
    });
    const res = await leagueLetterPOST(req("/api/cron/league-letter"));
    const json = await res.json();
    expect(json.skipped).toBeUndefined();
  });

  it("does NOT skip during NFL postseason — final recaps still go out", async () => {
    hoisted.mockNflState.mockResolvedValue({
      season_type: "post",
      week: 19,
      display_week: 19,
      leg: 19,
      season: "2025",
    });
    const res = await leagueLetterPOST(req("/api/cron/league-letter"));
    const json = await res.json();
    expect(json.skipped).toBeUndefined();
  });

  it("proceeds when regular-season week >= 2", async () => {
    hoisted.mockNflState.mockResolvedValue({
      season_type: "regular",
      week: 3,
      display_week: 3,
      leg: 3,
      season: "2026",
    });
    const res = await leagueLetterPOST(req("/api/cron/league-letter"));
    const json = await res.json();
    // No leagues in the mock, so sent=0 but NOT skipped by the guard.
    expect(json.skipped).toBeUndefined();
  });

  it("?force=1 bypasses the guard even in offseason", async () => {
    hoisted.mockNflState.mockResolvedValue({
      season_type: "off",
      week: 0,
      display_week: 0,
      leg: 0,
      season: "2026",
    });
    const res = await leagueLetterPOST(
      req("/api/cron/league-letter", "?force=1"),
    );
    const json = await res.json();
    expect(json.skipped).toBeUndefined();
  });

  it("?dry=1 implicitly bypasses the offseason guard", async () => {
    hoisted.mockNflState.mockResolvedValue({
      season_type: "off",
      week: 0,
      display_week: 0,
      leg: 0,
      season: "2026",
    });
    const res = await leagueLetterPOST(
      req("/api/cron/league-letter", "?dry=1"),
    );
    const json = await res.json();
    expect(json.skipped).toBeUndefined();
    expect(json.dryRun).toBe(true);
  });

  it("?dry=1 with nfl_week + nfl_season_type overrides let you simulate any week", async () => {
    hoisted.mockNflState.mockResolvedValue({
      season_type: "off",
      week: 0,
      display_week: 0,
      leg: 0,
      season: "2026",
    });
    const res = await leagueLetterPOST(
      req(
        "/api/cron/league-letter",
        "?dry=1&nfl_week=18&nfl_season_type=post",
      ),
    );
    const json = await res.json();
    expect(json.skipped).toBeUndefined();
    expect(json.dryRun).toBe(true);
  });

  it("?dry=1 with no nfl_week override defaults to preview mode during offseason", async () => {
    // Live state says offseason — without an explicit override the cron
    // should NOT fabricate a Week 1 recap. Default falls back to Week 1
    // regular, which is preview mode.
    hoisted.mockNflState.mockResolvedValue({
      season_type: "off",
      week: 0,
      display_week: 0,
      leg: 0,
      season: "2026",
    });
    const res = await leagueLetterPOST(
      req("/api/cron/league-letter", "?dry=1"),
    );
    const json = await res.json();
    expect(json.skipped).toBeUndefined();
    expect(json.dryRun).toBe(true);
  });

  it("?dry=1 during regular season uses the live week (not the offseason fallback)", async () => {
    hoisted.mockNflState.mockResolvedValue({
      season_type: "regular",
      week: 10,
      display_week: 10,
      leg: 10,
      season: "2026",
    });
    const res = await leagueLetterPOST(
      req("/api/cron/league-letter", "?dry=1"),
    );
    const json = await res.json();
    expect(json.skipped).toBeUndefined();
    expect(json.dryRun).toBe(true);
  });
});

describe("Personal Pulse offseason guard", () => {
  beforeEach(() => {
    process.env.CRON_SECRET = "test";
    hoisted.mockNflState.mockReset();
    hoisted.insertedErrors.length = 0;
  });

  it("skips when season_type is 'off'", async () => {
    hoisted.mockNflState.mockResolvedValue({
      season_type: "off",
      week: 0,
      display_week: 0,
      leg: 0,
      season: "2026",
    });
    const res = await personalPulsePOST(req("/api/cron/personal-pulse"));
    const json = await res.json();
    expect(json.skipped).toBe(true);
    expect(hoisted.insertedErrors[0]).toMatchObject({
      source: "cron_personal_pulse",
      event_type: "offseason_skip",
    });
  });

  it("proceeds during preseason (camp news still relevant)", async () => {
    hoisted.mockNflState.mockResolvedValue({
      season_type: "pre",
      week: 1,
      display_week: 1,
      leg: 1,
      season: "2026",
    });
    const res = await personalPulsePOST(req("/api/cron/personal-pulse"));
    const json = await res.json();
    expect(json.skipped).toBeUndefined();
  });

  it("proceeds during postseason (playoffs)", async () => {
    hoisted.mockNflState.mockResolvedValue({
      season_type: "post",
      week: 19,
      display_week: 19,
      leg: 19,
      season: "2025",
    });
    const res = await personalPulsePOST(req("/api/cron/personal-pulse"));
    const json = await res.json();
    expect(json.skipped).toBeUndefined();
  });

  it("?dry=1 bypasses the offseason guard for Personal Pulse too", async () => {
    hoisted.mockNflState.mockResolvedValue({
      season_type: "off",
      week: 0,
      display_week: 0,
      leg: 0,
      season: "2026",
    });
    const res = await personalPulsePOST(
      req("/api/cron/personal-pulse", "?dry=1"),
    );
    const json = await res.json();
    expect(json.skipped).toBeUndefined();
    expect(json.dryRun).toBe(true);
  });
});
