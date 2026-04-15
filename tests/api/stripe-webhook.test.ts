import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockUpdatePlan, mockConstructEvent } = vi.hoisted(() => ({
  mockUpdatePlan: vi.fn(),
  mockConstructEvent: vi.fn(),
}));

vi.mock("@/lib/stripe", () => ({
  stripe: () => ({
    webhooks: { constructEvent: mockConstructEvent },
  }),
  priceIdToPlan: (id: string | null) => {
    if (id === "price_starter") return "starter";
    if (id === "price_pro") return "pro";
    return "free";
  },
}));

vi.mock("@/lib/supabase/server", () => ({
  createServiceRoleClient: () => ({
    from: () => ({
      update: () => ({
        eq: async () => {
          return { error: null };
        },
      }),
    }),
  }),
  createClient: async () => ({}),
}));

// Intercept plan writes through a mocked client rather than a real one.
vi.mock("@/lib/supabase/server", async () => {
  return {
    createServiceRoleClient: () => ({
      from: (_t: string) => ({
        update: (patch: { plan_tier: string }) => ({
          eq: async (_col: string, value: string) => {
            mockUpdatePlan(value, patch.plan_tier);
            return { error: null };
          },
        }),
      }),
    }),
    createClient: async () => ({}),
  };
});

import { POST } from "@/app/api/stripe/webhook/route";

function req(body: string, sig = "t=123,v1=stub") {
  return new Request("http://localhost/api/stripe/webhook", {
    method: "POST",
    body,
    headers: { "stripe-signature": sig },
  });
}

describe("POST /api/stripe/webhook", () => {
  beforeEach(() => {
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
    mockConstructEvent.mockReset();
    mockUpdatePlan.mockReset();
  });

  it("returns 400 when signature is missing", async () => {
    const r = new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: "{}",
    });
    const res = await POST(r);
    expect(res.status).toBe(400);
  });

  it("returns 400 when signature is invalid", async () => {
    mockConstructEvent.mockImplementation(() => {
      throw new Error("bad signature");
    });
    const res = await POST(req("{}"));
    expect(res.status).toBe(400);
  });

  it("maps subscription.created with pro price to 'pro' plan", async () => {
    mockConstructEvent.mockReturnValue({
      type: "customer.subscription.created",
      data: {
        object: {
          status: "active",
          customer: "cus_123",
          items: { data: [{ price: { id: "price_pro" } }] },
        },
      },
    });
    const res = await POST(req("{}"));
    expect(res.status).toBe(200);
    expect(mockUpdatePlan).toHaveBeenCalledWith("cus_123", "pro");
  });

  it("downgrades to free when subscription is canceled", async () => {
    mockConstructEvent.mockReturnValue({
      type: "customer.subscription.deleted",
      data: {
        object: {
          status: "canceled",
          customer: "cus_xyz",
          items: { data: [{ price: { id: "price_pro" } }] },
        },
      },
    });
    const res = await POST(req("{}"));
    expect(res.status).toBe(200);
    expect(mockUpdatePlan).toHaveBeenCalledWith("cus_xyz", "free");
  });

  it("maps past_due subscription to free (not the original price)", async () => {
    mockConstructEvent.mockReturnValue({
      type: "customer.subscription.updated",
      data: {
        object: {
          status: "past_due",
          customer: "cus_abc",
          items: { data: [{ price: { id: "price_starter" } }] },
        },
      },
    });
    const res = await POST(req("{}"));
    expect(res.status).toBe(200);
    expect(mockUpdatePlan).toHaveBeenCalledWith("cus_abc", "free");
  });
});
