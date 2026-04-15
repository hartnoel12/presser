import { describe, it, expect, beforeEach } from "vitest";
import {
  buildUnsubscribeUrl,
  listUnsubscribeHeaders,
  validKind,
} from "@/lib/unsubscribe";

describe("buildUnsubscribeUrl", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = "https://thepresser.app";
  });

  it("includes token, kind, and type query params", () => {
    const url = buildUnsubscribeUrl({
      token: "abc-123",
      kind: "league_letter",
      tokenType: "user",
    });
    expect(url).toBe(
      "https://thepresser.app/unsubscribe?t=abc-123&kind=league_letter&type=user",
    );
  });

  it("distinguishes invite tokens from user tokens", () => {
    const url = buildUnsubscribeUrl({
      token: "xyz",
      kind: "all",
      tokenType: "invite",
    });
    expect(url).toContain("type=invite");
  });
});

describe("listUnsubscribeHeaders", () => {
  it("wraps URL in angle brackets and appends oneClick", () => {
    const headers = listUnsubscribeHeaders("https://x.com/u?t=1");
    expect(headers["List-Unsubscribe"]).toBe(
      "<https://x.com/u?t=1&oneClick=1>",
    );
    expect(headers["List-Unsubscribe-Post"]).toBe(
      "List-Unsubscribe=One-Click",
    );
  });
});

describe("validKind", () => {
  it("accepts known kinds", () => {
    expect(validKind("personal_pulse")).toBe("personal_pulse");
    expect(validKind("league_letter")).toBe("league_letter");
  });

  it("falls back to 'all' for unknown/missing kinds", () => {
    expect(validKind(null)).toBe("all");
    expect(validKind(undefined)).toBe("all");
    expect(validKind("garbage")).toBe("all");
    expect(validKind("all")).toBe("all");
  });
});
