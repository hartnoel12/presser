import { describe, it, expect } from "vitest";
import { NFL_STADIUMS, isWeatherNotable } from "@/lib/nfl-stadiums";

describe("NFL_STADIUMS", () => {
  it("covers all 32 teams", () => {
    const abbrs = Object.keys(NFL_STADIUMS).sort();
    expect(abbrs).toHaveLength(32);
    expect(abbrs).toContain("KC");
    expect(abbrs).toContain("LAR");
    expect(abbrs).toContain("LAC");
    expect(abbrs).toContain("LV");
    expect(abbrs).toContain("WAS");
  });

  it("flags fixed-roof domes as indoor", () => {
    const domes = ["MIN", "DET", "NO", "LV"];
    for (const t of domes) {
      expect(NFL_STADIUMS[t].indoor, `${t} should be indoor`).toBe(true);
    }
  });

  it("flags retractable roofs as indoor (skip weather fetch)", () => {
    const retractables = ["DAL", "ATL", "ARI", "HOU", "IND", "LAR", "LAC"];
    for (const t of retractables) {
      expect(NFL_STADIUMS[t].indoor, `${t} should be indoor`).toBe(true);
    }
  });

  it("leaves true outdoor stadiums outdoor", () => {
    const outdoor = ["GB", "CHI", "BUF", "DEN", "NE", "PIT", "SEA"];
    for (const t of outdoor) {
      expect(NFL_STADIUMS[t].indoor, `${t} should be outdoor`).toBe(false);
    }
  });

  it("has finite coordinates for every stadium", () => {
    for (const [abbr, s] of Object.entries(NFL_STADIUMS)) {
      expect(Number.isFinite(s.lat), `${abbr} lat`).toBe(true);
      expect(Number.isFinite(s.lon), `${abbr} lon`).toBe(true);
      expect(Math.abs(s.lat), `${abbr} lat sane`).toBeLessThan(90);
      expect(Math.abs(s.lon), `${abbr} lon sane`).toBeLessThan(180);
    }
  });

  it("has city + venue set for every stadium", () => {
    for (const [abbr, s] of Object.entries(NFL_STADIUMS)) {
      expect(s.city, `${abbr} city`).toBeTruthy();
      expect(s.venue, `${abbr} venue`).toBeTruthy();
    }
  });
});

describe("isWeatherNotable", () => {
  it("flags wind ≥ 15mph", () => {
    expect(isWeatherNotable({ windMph: 15, precipitation: 0 })).toBe(true);
    expect(isWeatherNotable({ windMph: 14, precipitation: 0 })).toBe(false);
  });

  it("flags precipitation ≥ 0.1in", () => {
    expect(isWeatherNotable({ windMph: 0, precipitation: 0.1 })).toBe(true);
    expect(isWeatherNotable({ windMph: 0, precipitation: 0.09 })).toBe(false);
  });

  it("returns false for calm conditions", () => {
    expect(isWeatherNotable({ windMph: 5, precipitation: 0 })).toBe(false);
  });
});
