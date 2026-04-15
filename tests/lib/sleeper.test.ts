import { describe, it, expect, vi, afterEach } from "vitest";
import {
  sleeperAvatarUrl,
  currentNFLSeason,
  getUser,
  getLeagueRosters,
} from "@/lib/sleeper";

describe("sleeperAvatarUrl", () => {
  it("builds the thumb URL for a given avatar id", () => {
    expect(sleeperAvatarUrl("abc123")).toBe(
      "https://sleepercdn.com/avatars/thumbs/abc123",
    );
  });

  it("returns null for null/undefined", () => {
    expect(sleeperAvatarUrl(null)).toBe(null);
    expect(sleeperAvatarUrl(undefined)).toBe(null);
  });
});

describe("currentNFLSeason", () => {
  it("returns current year from March onward", () => {
    expect(currentNFLSeason(new Date("2025-03-15T00:00:00Z"))).toBe("2025");
    expect(currentNFLSeason(new Date("2025-11-01T00:00:00Z"))).toBe("2025");
  });

  it("returns previous year in Jan/Feb", () => {
    expect(currentNFLSeason(new Date("2025-01-20T00:00:00Z"))).toBe("2024");
    expect(currentNFLSeason(new Date("2025-02-02T00:00:00Z"))).toBe("2024");
  });
});

describe("Sleeper API helpers", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("getUser calls the expected endpoint", async () => {
    const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(async () =>
      new Response(
        JSON.stringify({ user_id: "u1", username: "mike", display_name: "Mike", avatar: null }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const u = await getUser("mike");
    expect(u.user_id).toBe("u1");
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.sleeper.app/v1/user/mike");
  });

  it("getLeagueRosters throws on non-ok", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 404 })),
    );
    await expect(getLeagueRosters("abc")).rejects.toThrow(/404/);
  });

  it("URL-encodes usernames with special chars", async () => {
    const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(async () =>
      new Response(JSON.stringify({ user_id: "u1", username: "a b", display_name: "", avatar: null }), {
        status: 200,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await getUser("a b");
    expect(fetchMock.mock.calls[0][0]).toContain("a%20b");
  });
});
