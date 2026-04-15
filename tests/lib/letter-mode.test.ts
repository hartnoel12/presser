import { describe, it, expect } from "vitest";
import { decideLetterMode, playoffRounds } from "@/lib/letter-mode";

const STANDARD_LEAGUE = {
  settings: { playoff_week_start: 15, playoff_teams: 6 },
};

describe("playoffRounds", () => {
  it("returns 3 for 6-team brackets", () => {
    expect(playoffRounds(6)).toBe(3);
  });
  it("returns 2 for 4-team brackets", () => {
    expect(playoffRounds(4)).toBe(2);
  });
  it("returns 3 for 8-team brackets", () => {
    expect(playoffRounds(8)).toBe(3);
  });
  it("defaults to 3 when teams is undefined", () => {
    expect(playoffRounds(undefined)).toBe(3);
  });
});

describe("decideLetterMode", () => {
  it("returns 'preview' for NFL week 1", () => {
    expect(decideLetterMode(1, "regular", STANDARD_LEAGUE)).toBe("preview");
  });

  it("returns 'regular' for mid-season weeks", () => {
    expect(decideLetterMode(2, "regular", STANDARD_LEAGUE)).toBe("regular");
    expect(decideLetterMode(10, "regular", STANDARD_LEAGUE)).toBe("regular");
    expect(decideLetterMode(17, "regular", STANDARD_LEAGUE)).toBe("regular");
  });

  it("returns 'final_recap' the Thursday after championship week", () => {
    // Standard 6-team playoffs starting week 15:
    //   playoffs: weeks 15, 16, 17 (championship). Final recap on NFL week 18.
    expect(decideLetterMode(18, "regular", STANDARD_LEAGUE)).toBe("final_recap");
  });

  it("handles leagues that play through week 18 (championship week 18)", () => {
    const late = { settings: { playoff_week_start: 16, playoff_teams: 6 } };
    // championship week = 18; final recap Thursday of NFL week 19
    expect(decideLetterMode(17, "regular", late)).toBe("regular");
    expect(decideLetterMode(18, "regular", late)).toBe("regular");
    expect(decideLetterMode(19, "post", late)).toBe("final_recap");
  });

  it("skips beyond final recap week", () => {
    expect(decideLetterMode(20, "post", STANDARD_LEAGUE)).toBe("skip");
  });

  it("skips preseason + offseason season_types", () => {
    expect(decideLetterMode(1, "pre", STANDARD_LEAGUE)).toBe("skip");
    expect(decideLetterMode(1, "off", STANDARD_LEAGUE)).toBe("skip");
  });

  it("accepts regular + post season_types", () => {
    expect(decideLetterMode(2, "regular", STANDARD_LEAGUE)).toBe("regular");
    expect(decideLetterMode(18, "post", STANDARD_LEAGUE)).toBe("final_recap");
  });

  it("defaults playoff_week_start to 15 when missing", () => {
    const noSettings = { settings: {} };
    // defaults: start=15, teams=6 → rounds=3 → lastPlayed=17, final_recap=18
    expect(decideLetterMode(18, "regular", noSettings)).toBe("final_recap");
  });

  it("handles 4-team brackets (2 rounds)", () => {
    const small = { settings: { playoff_week_start: 16, playoff_teams: 4 } };
    // rounds=2, lastPlayed=17, final_recap=18
    expect(decideLetterMode(17, "regular", small)).toBe("regular");
    expect(decideLetterMode(18, "regular", small)).toBe("final_recap");
    expect(decideLetterMode(19, "post", small)).toBe("skip");
  });
});
