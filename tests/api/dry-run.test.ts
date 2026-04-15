import { describe, it, expect, vi, beforeEach } from "vitest";

const hoisted = vi.hoisted(() => ({
  mockSendEmail: vi.fn(),
  mockGenerateLL: vi.fn(),
  mockGeneratePP: vi.fn(),
  insertCalls: [] as Array<{ table: string; row: unknown }>,
}));

vi.mock("@/lib/resend", () => ({
  sendEmail: hoisted.mockSendEmail,
}));

vi.mock("@/lib/anthropic", async (orig) => {
  const real =
    (await orig()) as typeof import("@/lib/anthropic");
  return {
    ...real,
    generateLeagueLetter: hoisted.mockGenerateLL,
    generatePersonalPulse: hoisted.mockGeneratePP,
  };
});

vi.mock("@/lib/sleeper", () => ({
  getLeague: vi.fn().mockResolvedValue({ league_id: "sl1", season: "2025" }),
  getLeagueRosters: vi.fn().mockResolvedValue([]),
  getLeagueUsers: vi.fn().mockResolvedValue([]),
  getMatchups: vi.fn().mockResolvedValue([]),
  getTransactions: vi.fn().mockResolvedValue([]),
  getNFLState: vi.fn().mockResolvedValue({ week: 10, display_week: 10, leg: 10, season: "2025", season_type: "regular" }),
  getCachedNFLPlayers: vi.fn().mockResolvedValue({}),
  getLeagueChain: vi.fn().mockResolvedValue([{ league_id: "sl1", season: "2025" }]),
  sleeperAvatarUrl: () => null,
  currentNFLSeason: () => "2025",
  fetchAllNFLPlayers: vi.fn().mockResolvedValue({}),
}));

vi.mock("@/lib/espn", () => ({
  getNFLScoreboard: vi.fn().mockResolvedValue([]),
  pickWatchlistGames: () => [],
  rosteredTeamCounts: () => ({}),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServiceRoleClient: () => {
    const leaguesRow = {
      id: "L1",
      league_name: "Test League",
      provider: "sleeper",
      provider_league_id: "sl1",
      sleeper_league_id: "sl1",
      user_id: "U1",
      season: "2025",
      league_letter_enabled: true,
      type: "fantasy",
      is_active: true,
      league_letter_tone: "funny_savage",
      manager_nicknames: {},
    };
    return {
      from: (table: string) => {
        if (table === "leagues") {
          const chain = {
            select: () => chain,
            eq: () => chain,
            returns: () => Promise.resolve({ data: [leaguesRow] }),
          };
          return chain;
        }
        if (table === "newsletters") {
          return {
            insert: (row: unknown) => {
              hoisted.insertCalls.push({ table, row });
              return {
                select: () => ({
                  single: async () => ({ data: { share_token: "tok" } }),
                }),
              };
            },
            select: () => ({
              eq: () => ({
                eq: () => ({
                  order: () => ({
                    limit: async () => ({ data: [] }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === "league_history") {
          return {
            upsert: async () => ({ error: null }),
            select: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({ maybeSingle: async () => ({ data: null }) }),
                  order: () => Promise.resolve({ data: [] }),
                }),
                order: () => Promise.resolve({ data: [] }),
              }),
            }),
          };
        }
        if (table === "sleeper_connections") {
          return {
            select: () => ({
              in: async () => ({ data: [] }),
              eq: () => ({
                maybeSingle: async () => ({ data: { sleeper_user_id: "U1" } }),
              }),
            }),
          };
        }
        if (table === "espn_connections") {
          return {
            select: () => ({
              in: async () => ({ data: [] }),
              eq: () => ({
                maybeSingle: async () => ({ data: null }),
              }),
            }),
          };
        }
        if (table === "profiles") {
          return {
            select: () => ({
              in: async () => ({
                data: [
                  {
                    id: "U1",
                    email: "owner@test.com",
                    unsubscribe_token: "tok1",
                  },
                ],
              }),
            }),
          };
        }
        if (table === "notification_prefs") {
          return {
            select: () => ({
              in: async () => ({
                data: [{ user_id: "U1", league_letter_email_enabled: true }],
              }),
            }),
          };
        }
        if (table === "league_invites") {
          return {
            select: () => ({
              eq: async () => ({
                data: [{ email: "alex@ext.com", invite_token: "inv1", opted_out: false }],
              }),
            }),
          };
        }
        if (table === "player_news") {
          return {
            select: () => ({
              gte: async () => ({ data: [] }),
            }),
          };
        }
        return {};
      },
    };
  },
}));

import { POST as leagueLetterPOST } from "@/app/api/cron/league-letter/route";

function req(qs = "") {
  return new Request(`http://localhost/api/cron/league-letter${qs}`, {
    method: "POST",
    headers: { authorization: "Bearer test" },
  });
}

describe("league-letter cron dry-run", () => {
  beforeEach(() => {
    process.env.CRON_SECRET = "test";
    hoisted.mockSendEmail.mockReset();
    hoisted.mockGenerateLL.mockReset();
    hoisted.mockGeneratePP.mockReset();
    hoisted.insertCalls.length = 0;
    hoisted.mockGenerateLL.mockResolvedValue({
      subject: "Mock subject",
      html: "<p>mock</p>",
      text: "mock",
      blocks: [],
    });
  });

  it("with ?dry=1: does not send email, does not insert newsletter", async () => {
    const res = await leagueLetterPOST(req("?dry=1"));
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.dryRun).toBe(true);
    expect(json.sent).toBe(0);
    expect(hoisted.mockSendEmail).not.toHaveBeenCalled();
    expect(
      hoisted.insertCalls.find((c) => c.table === "newsletters"),
    ).toBeUndefined();
    expect(Array.isArray(json.dryPreviews)).toBe(true);
  });

  it("dry-run preview lists would-send recipients", async () => {
    const res = await leagueLetterPOST(req("?dry=1"));
    const json = await res.json();
    const preview = json.dryPreviews[0];
    expect(preview.subject).toBe("Mock subject");
    expect(preview.recipients.users).toContain("owner@test.com");
    expect(preview.recipients.invites).toContain("alex@ext.com");
  });

  it("with ?skip_ai=1: does not call Claude and returns context only", async () => {
    const res = await leagueLetterPOST(req("?dry=1&skip_ai=1"));
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(hoisted.mockGenerateLL).not.toHaveBeenCalled();
    expect(json.dryPreviews[0].contextOnly).toBe(true);
  });

  it("?league_id filters to a single league", async () => {
    // Just confirm the param is forwarded; our mock returns the same row either way.
    const res = await leagueLetterPOST(req("?dry=1&league_id=L1"));
    expect(res.status).toBe(200);
  });
});
