import { describe, it, expect } from "vitest";
import {
  weekdayInTz,
  teamsPlayingByWeekday,
  shouldBriefToday,
} from "@/lib/brief-schedule";
import type { NFLGame } from "@/lib/espn";
import type { League } from "@/types";

function fantasy(): Pick<League, "type" | "nfl_team"> {
  return { type: "fantasy", nfl_team: null };
}
function realTeam(abbr: string): Pick<League, "type" | "nfl_team"> {
  return { type: "real_team", nfl_team: abbr };
}

function game(
  home: string,
  away: string,
  kickoffIso: string,
): NFLGame {
  return {
    gameId: `${home}-${away}-${kickoffIso}`,
    kickoff: kickoffIso,
    status: "scheduled",
    home: { team: home, abbr: home },
    away: { team: away, abbr: away },
  };
}

describe("weekdayInTz", () => {
  it("maps a kickoff ISO to the right weekday in the user's tz", () => {
    // Sunday 1pm ET = 2025-11-09T18:00Z
    expect(weekdayInTz(new Date("2025-11-09T18:00Z"), "America/New_York")).toBe(
      "Sun",
    );
  });

  it("splits a Monday-night game across tz boundaries correctly", () => {
    // MNF kickoff 8:15pm ET Monday = 2025-11-10T01:15Z (Tue in UTC)
    // For an ET user it's still Monday local time at kickoff.
    const mnf = new Date("2025-11-11T01:15Z");
    expect(weekdayInTz(mnf, "America/New_York")).toBe("Mon");
    // For Tokyo user it's Tuesday morning already.
    expect(weekdayInTz(mnf, "Asia/Tokyo")).toBe("Tue");
  });
});

describe("teamsPlayingByWeekday", () => {
  it("buckets games by kickoff weekday in the user's tz", () => {
    const games: NFLGame[] = [
      // TNF 8:15pm ET Thu = 2025-11-07T01:15Z (Fri in UTC)
      game("KC", "BUF", "2025-11-07T01:15Z"),
      // Sunday 1pm ET
      game("DAL", "PHI", "2025-11-09T18:00Z"),
      // MNF 8:15pm ET Mon = 2025-11-11T01:15Z (Tue in UTC)
      game("NE", "NYJ", "2025-11-11T01:15Z"),
    ];
    const map = teamsPlayingByWeekday(games, "America/New_York");
    expect(map.Thu.has("KC")).toBe(true);
    expect(map.Sun.has("DAL")).toBe(true);
    expect(map.Mon.has("NE")).toBe(true);
  });

  it("puts Thursday-night games on Thursday (ET user)", () => {
    // TNF 8:15pm ET Thu Nov 6 2025 = 2025-11-07T01:15Z
    const games: NFLGame[] = [game("KC", "BUF", "2025-11-07T01:15Z")];
    const map = teamsPlayingByWeekday(games, "America/New_York");
    // 8:15pm ET Thu is still Thursday local — check:
    // UTC 01:15 on 2025-11-07 is 20:15 on 2025-11-06 in America/New_York.
    // 2025-11-06 is a Thursday. So both KC and BUF should land under "Thu".
    expect(map.Thu.has("KC")).toBe(true);
    expect(map.Thu.has("BUF")).toBe(true);
  });

  it("ignores games with unparseable kickoff", () => {
    const games: NFLGame[] = [
      { ...game("KC", "BUF", "2025-11-09T18:00Z"), kickoff: "junk" },
    ];
    const map = teamsPlayingByWeekday(games, "America/New_York");
    for (const day of Object.values(map)) expect(day.size).toBe(0);
  });
});

describe("shouldBriefToday", () => {
  const thursday = new Date("2025-11-06T14:00Z"); // Thu 9am ET
  const sunday = new Date("2025-11-09T14:00Z"); // Sun 9am ET
  const monday = new Date("2025-11-10T14:00Z"); // Mon 9am ET

  const teamsByDay = teamsPlayingByWeekday(
    [
      game("KC", "BUF", "2025-11-07T01:15Z"), // TNF Thu night ET → Thu
      game("DAL", "PHI", "2025-11-09T18:00Z"), // Sun 1pm ET
      game("NE", "NYJ", "2025-11-11T01:15Z"), // MNF Mon night ET → Mon
    ],
    "America/New_York",
  );

  it("fantasy league fires Thursday", () => {
    expect(shouldBriefToday(fantasy(), thursday, "America/New_York", teamsByDay)).toBe(true);
    expect(shouldBriefToday(fantasy(), sunday, "America/New_York", teamsByDay)).toBe(false);
  });

  it("NFL-team follow fires on that team's game day", () => {
    expect(shouldBriefToday(realTeam("DAL"), sunday, "America/New_York", teamsByDay)).toBe(true);
    expect(shouldBriefToday(realTeam("DAL"), thursday, "America/New_York", teamsByDay)).toBe(false);
  });

  it("Patriots fan gets briefed on MNF Monday", () => {
    expect(shouldBriefToday(realTeam("NE"), monday, "America/New_York", teamsByDay)).toBe(true);
    expect(shouldBriefToday(realTeam("NE"), sunday, "America/New_York", teamsByDay)).toBe(false);
  });

  it("Chiefs/Bills fans get briefed Thursday (TNF)", () => {
    expect(shouldBriefToday(realTeam("KC"), thursday, "America/New_York", teamsByDay)).toBe(true);
    expect(shouldBriefToday(realTeam("BUF"), thursday, "America/New_York", teamsByDay)).toBe(true);
  });

  it("returns false for a team on a bye week (not in any bucket)", () => {
    expect(shouldBriefToday(realTeam("MIA"), sunday, "America/New_York", teamsByDay)).toBe(false);
    expect(shouldBriefToday(realTeam("MIA"), thursday, "America/New_York", teamsByDay)).toBe(false);
  });

  it("real_team with null nfl_team is never due", () => {
    expect(
      shouldBriefToday(
        { type: "real_team", nfl_team: null },
        sunday,
        "America/New_York",
        teamsByDay,
      ),
    ).toBe(false);
  });
});
