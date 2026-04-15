import { describe, it, expect } from "vitest";
import { parseBlocks, isLetterBlock } from "@/lib/letter-blocks";
import {
  renderBlocksToHtml,
  renderBlocksToText,
} from "@/lib/letter-renderer";
import type { LetterBlock } from "@/lib/letter-blocks";

describe("isLetterBlock", () => {
  it("accepts known types", () => {
    expect(isLetterBlock({ type: "intro", body: "x" })).toBe(true);
    expect(isLetterBlock({ type: "recap_matchup" })).toBe(true);
  });
  it("rejects unknown types and non-objects", () => {
    expect(isLetterBlock({ type: "garbage" })).toBe(false);
    expect(isLetterBlock(null)).toBe(false);
    expect(isLetterBlock("intro")).toBe(false);
  });
});

describe("parseBlocks", () => {
  it("parses a clean JSON array", () => {
    const json = JSON.stringify([{ type: "intro", body: "Cold open." }]);
    const out = parseBlocks(json);
    expect(out).not.toBeNull();
    expect(out![0].type).toBe("intro");
  });

  it("strips ```json fences", () => {
    const fenced =
      "```json\n[" +
      JSON.stringify({ type: "intro", body: "Hi" }) +
      "]\n```";
    expect(parseBlocks(fenced)).not.toBeNull();
  });

  it("returns null on invalid JSON", () => {
    expect(parseBlocks("not json")).toBeNull();
  });

  it("filters out unknown block types", () => {
    const json = JSON.stringify([
      { type: "intro", body: "ok" },
      { type: "garbage" },
    ]);
    const out = parseBlocks(json);
    expect(out).toHaveLength(1);
  });

  it("returns null when no valid blocks remain", () => {
    expect(
      parseBlocks(JSON.stringify([{ type: "garbage" }])),
    ).toBeNull();
  });
});

describe("renderBlocksToHtml", () => {
  const blocks: LetterBlock[] = [
    { type: "intro", body: "Cold open." },
    {
      type: "recap_matchup",
      home: { manager: "Alex", points: 121.3 },
      away: { manager: "Maria", points: 118.6 },
      margin: 2.7,
      winner: "home",
      decisivePlayer: {
        manager: "Maria",
        player: "Jayden Daniels",
        points: -0.1,
      },
      narrative: "Maria's QB kneeled the season away.",
    },
    {
      type: "power_rankings",
      rows: [
        {
          rank: 1,
          manager: "Alex",
          record: "7-1",
          pointsPerGame: 124.3,
          luck: 0.1,
          note: "Top of the league.",
        },
      ],
    },
  ];

  it("includes every block's distinguishing content", () => {
    const html = renderBlocksToHtml(blocks);
    expect(html).toContain("Cold open.");
    expect(html).toContain("Alex");
    expect(html).toContain("121.3");
    expect(html).toContain("Jayden Daniels");
    expect(html).toContain("Maria's QB kneeled");
    expect(html).toContain("Top of the league");
  });

  it("inserts section headings between groups", () => {
    const html = renderBlocksToHtml(blocks);
    expect(html).toContain("Last week");
    expect(html).toContain("Power rankings");
  });

  it("escapes HTML in user-controlled fields", () => {
    const html = renderBlocksToHtml([
      { type: "intro", body: "<script>alert(1)</script>" },
    ]);
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });
});

describe("renderBlocksToText", () => {
  it("emits a plain-text version with section headers", () => {
    const text = renderBlocksToText([
      { type: "intro", body: "Welcome." },
      {
        type: "recap_matchup",
        home: { manager: "Alex", points: 100 },
        away: { manager: "Maria", points: 90 },
        margin: 10,
        winner: "home",
        narrative: "Alex won.",
      },
    ]);
    expect(text).toContain("=== LAST WEEK ===");
    expect(text).toContain("Alex 100.0 - 90.0 Maria");
  });
});
