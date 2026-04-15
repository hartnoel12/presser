import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockService } = vi.hoisted(() => ({ mockService: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({
  createServiceRoleClient: () => mockService(),
}));

vi.mock("@/lib/rotowire", () => ({
  fetchAndParseRSS: vi.fn(async () => []),
}));

vi.mock("@/lib/sleeper", () => ({
  getLeague: vi.fn(),
  getLeagueRosters: vi.fn(),
  getLeagueUsers: vi.fn(),
  getMatchups: vi.fn(),
  fetchAllNFLPlayers: vi.fn(async () => ({})),
}));

vi.mock("@/lib/anthropic", () => ({
  generatePersonalPulse: vi.fn(),
  generateLeagueLetter: vi.fn(),
}));

vi.mock("@/lib/resend", () => ({
  sendEmail: vi.fn(),
}));

import { POST as ingestNews } from "@/app/api/cron/ingest-news/route";
import { POST as personalPulse } from "@/app/api/cron/personal-pulse/route";
import { POST as leagueLetter } from "@/app/api/cron/league-letter/route";

function req(bearer?: string) {
  return new Request("http://localhost/api/cron/x", {
    method: "POST",
    headers: bearer ? { authorization: `Bearer ${bearer}` } : {},
  });
}

describe("cron route auth", () => {
  beforeEach(() => {
    process.env.CRON_SECRET = "s3cr3t";
    mockService.mockReturnValue({
      from: () => ({
        upsert: async () => ({ error: null, count: 0 }),
        select: () => ({
          eq: () => ({ data: [] }),
          data: [],
        }),
      }),
    });
  });

  it.each([
    ["ingest-news", ingestNews],
    ["personal-pulse", personalPulse],
    ["league-letter", leagueLetter],
  ])("%s rejects missing authorization", async (_name, handler) => {
    const res = await handler(req());
    expect(res.status).toBe(401);
  });

  it.each([
    ["ingest-news", ingestNews],
    ["personal-pulse", personalPulse],
    ["league-letter", leagueLetter],
  ])("%s rejects wrong bearer", async (_name, handler) => {
    const res = await handler(req("wrong"));
    expect(res.status).toBe(401);
  });

  it("ingest-news returns 200 with correct bearer and empty feed", async () => {
    const res = await ingestNews(req("s3cr3t"));
    expect(res.status).toBe(200);
  });
});
