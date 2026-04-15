import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { parseHeadline, fetchAndParseRSS } from "@/lib/rotowire";

describe("parseHeadline", () => {
  it("parses 'Name (TEAM) - note' format", () => {
    const r = parseHeadline("Christian McCaffrey (SF) - questionable with knee");
    expect(r.playerName).toBe("Christian McCaffrey");
    expect(r.team).toBe("SF");
  });

  it("parses 'Name, TEAM - note' format", () => {
    const r = parseHeadline("Tyreek Hill, MIA - practiced limited");
    expect(r.playerName).toBe("Tyreek Hill");
    expect(r.team).toBe("MIA");
  });

  it("handles three-letter team codes", () => {
    const r = parseHeadline("Some Player (LAC) - injured");
    expect(r.team).toBe("LAC");
  });

  it("falls back when no team marker is present", () => {
    const r = parseHeadline("Breaking News - something happened");
    expect(r.playerName).toBe("Breaking News");
    expect(r.team).toBe(null);
  });
});

describe("fetchAndParseRSS", () => {
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <item>
    <title>Josh Allen (BUF) - threw three picks</title>
    <description>Allen struggled in the snow.</description>
    <pubDate>Mon, 13 Nov 2023 14:00:00 GMT</pubDate>
  </item>
  <item>
    <title>Saquon Barkley, PHI - 100 yards</title>
    <description>Strong game.</description>
    <pubDate>Mon, 13 Nov 2023 15:00:00 GMT</pubDate>
  </item>
</channel></rss>`;

  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(sampleXml, { status: 200, headers: { "Content-Type": "application/xml" } }),
      ),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("parses multiple RSS items", async () => {
    const items = await fetchAndParseRSS();
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      playerName: "Josh Allen",
      team: "BUF",
      headline: expect.stringContaining("Josh Allen"),
    });
    expect(items[1].team).toBe("PHI");
  });

  it("returns ISO publishedAt dates", async () => {
    const items = await fetchAndParseRSS();
    expect(items[0].publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(new Date(items[0].publishedAt).getUTCFullYear()).toBe(2023);
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 500 })),
    );
    await expect(fetchAndParseRSS()).rejects.toThrow(/500/);
  });
});
