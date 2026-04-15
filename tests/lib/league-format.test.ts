import { describe, it, expect } from "vitest";
import { detectLeagueFormat } from "@/lib/letter-mode";

describe("detectLeagueFormat", () => {
  it("returns 'dynasty' when settings.type === 2", () => {
    expect(detectLeagueFormat({ settings: { type: 2 } })).toBe("dynasty");
  });

  it("returns 'keeper' when settings.type === 1", () => {
    expect(detectLeagueFormat({ settings: { type: 1 } })).toBe("keeper");
  });

  it("returns 'redraft' when settings.type === 0", () => {
    expect(detectLeagueFormat({ settings: { type: 0 } })).toBe("redraft");
  });

  it("defaults to 'redraft' when type is undefined", () => {
    expect(detectLeagueFormat({ settings: {} })).toBe("redraft");
    expect(detectLeagueFormat({})).toBe("redraft");
  });

  it("defaults to 'redraft' for unknown type values", () => {
    expect(detectLeagueFormat({ settings: { type: 99 } })).toBe("redraft");
  });
});
