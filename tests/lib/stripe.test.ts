import { describe, it, expect, beforeEach } from "vitest";
import { priceIdToPlan } from "@/lib/stripe";

describe("priceIdToPlan", () => {
  beforeEach(() => {
    process.env.STRIPE_STARTER_PRICE_ID = "price_starter";
    process.env.STRIPE_PRO_PRICE_ID = "price_pro";
  });

  it("maps starter price to starter plan", () => {
    expect(priceIdToPlan("price_starter")).toBe("starter");
  });

  it("maps pro price to pro plan", () => {
    expect(priceIdToPlan("price_pro")).toBe("pro");
  });

  it("falls back to free for unknown price", () => {
    expect(priceIdToPlan("price_mystery")).toBe("free");
  });

  it("returns free for null/undefined", () => {
    expect(priceIdToPlan(null)).toBe("free");
    expect(priceIdToPlan(undefined)).toBe("free");
  });
});
