import { describe, it, expect, vi, afterEach } from "vitest";
import {
  getNFLScoreboard,
  pickWatchlistGames,
  rosteredTeamCounts,
} from "@/lib/espn";
import type { NFLGame } from "@/lib/espn";

afterEach(() => vi.unstubAllGlobals());

describe("getNFLScoreboard", () => {
  it("parses ESPN's scoreboard payload", async () => {
    const payload = {
      events: [
        {
          id: "401547439",
          date: "2025-11-09T18:00Z",
          status: { type: { name: "STATUS_SCHEDULED" } },
          competitions: [
            {
              competitors: [
                {
                  homeAway: "home",
                  team: { displayName: "Dallas Cowboys", abbreviation: "DAL" },
                  records: [{ summary: "5-3" }],
                },
                {
                  homeAway: "away",
                  team: { displayName: "Philadelphia Eagles", abbreviation: "PHI" },
                  records: [{ summary: "6-2" }],
                },
              ],
              odds: [{ details: "PHI -3.5", overUnder: 47.5 }],
              broadcasts: [{ names: ["FOX"] }],
              venue: { fullName: "AT&T Stadium" },
            },
          ],
        },
      ],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 })),
    );
    const games = await getNFLScoreboard(10);
    expect(games).toHaveLength(1);
    expect(games[0]).toMatchObject({
      gameId: "401547439",
      home: { abbr: "DAL", record: "5-3" },
      away: { abbr: "PHI", record: "6-2" },
      spread: "PHI -3.5",
      overUnder: 47.5,
      broadcast: "FOX",
    });
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 500 })),
    );
    await expect(getNFLScoreboard(10)).rejects.toThrow(/500/);
  });
});

describe("rosteredTeamCounts", () => {
  it("tallies players per NFL team across rosters", () => {
    const counts = rosteredTeamCounts(
      [{ players: ["p1", "p2", "p3"] }, { players: ["p4", "p5"] }],
      {
        p1: { team: "DAL" },
        p2: { team: "DAL" },
        p3: { team: "PHI" },
        p4: { team: "PHI" },
        p5: { team: "KC" },
      },
    );
    expect(counts.DAL).toBe(2);
    expect(counts.PHI).toBe(2);
    expect(counts.KC).toBe(1);
  });
});

describe("pickWatchlistGames", () => {
  const games: NFLGame[] = [
    {
      gameId: "1",
      kickoff: "x",
      status: "scheduled",
      home: { team: "Cowboys", abbr: "DAL" },
      away: { team: "Eagles", abbr: "PHI" },
    },
    {
      gameId: "2",
      kickoff: "x",
      status: "scheduled",
      home: { team: "Texans", abbr: "HOU" },
      away: { team: "Jets", abbr: "NYJ" },
    },
    {
      gameId: "3",
      kickoff: "x",
      status: "final",
      home: { team: "Bears", abbr: "CHI" },
      away: { team: "Lions", abbr: "DET" },
    },
  ];

  it("ranks games by total rostered players and skips finals", () => {
    const out = pickWatchlistGames(
      games,
      { DAL: 4, PHI: 3, HOU: 1, NYJ: 1, DET: 5, CHI: 2 },
      2,
    );
    expect(out).toHaveLength(2);
    // DAL+PHI = 7 (top), HOU+NYJ = 2 (next), DET game is final → excluded
    expect(out[0].gameId).toBe("1");
    expect(out[1].gameId).toBe("2");
  });
});
