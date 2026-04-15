import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockProfileLookup, mockUpsertPrefs, mockUpdateInvites, mockInsertCronErr } =
  vi.hoisted(() => ({
    mockProfileLookup: vi.fn(),
    mockUpsertPrefs: vi.fn(),
    mockUpdateInvites: vi.fn(),
    mockInsertCronErr: vi.fn(),
  }));

vi.mock("@/lib/supabase/server", () => ({
  createServiceRoleClient: () => ({
    from: (table: string) => {
      if (table === "profiles") {
        return {
          select: () => ({
            ilike: () => ({
              maybeSingle: async () => ({ data: mockProfileLookup() }),
            }),
          }),
        };
      }
      if (table === "notification_prefs") {
        return {
          upsert: (
            row: Record<string, unknown>,
            opts: { onConflict?: string },
          ) => {
            mockUpsertPrefs(row, opts);
            return Promise.resolve({ error: null });
          },
        };
      }
      if (table === "league_invites") {
        return {
          update: (patch: Record<string, unknown>) => ({
            eq: async (col: string, v: string) => {
              mockUpdateInvites({ patch, col, v });
              return { error: null };
            },
          }),
        };
      }
      if (table === "cron_errors") {
        return {
          insert: async (row: Record<string, unknown>) => {
            mockInsertCronErr(row);
            return { error: null };
          },
        };
      }
      return {};
    },
  }),
}));

const { mockVerify } = vi.hoisted(() => ({ mockVerify: vi.fn() }));

vi.mock("svix", () => ({
  Webhook: class {
    verify(body: string) {
      return mockVerify(body);
    }
  },
}));

import { POST } from "@/app/api/webhooks/resend/route";

function req(body: object | string, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/webhooks/resend", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: {
      "svix-id": "msg_1",
      "svix-timestamp": String(Math.floor(Date.now() / 1000)),
      "svix-signature": "v1,sig",
      ...headers,
    },
  });
}

describe("POST /api/webhooks/resend", () => {
  beforeEach(() => {
    process.env.RESEND_WEBHOOK_SECRET = "whsec_test";
    mockProfileLookup.mockReset();
    mockUpsertPrefs.mockReset();
    mockUpdateInvites.mockReset();
    mockInsertCronErr.mockReset();
    mockVerify.mockReset();
  });

  it("returns 500 when secret is not configured", async () => {
    delete process.env.RESEND_WEBHOOK_SECRET;
    const res = await POST(req({}));
    expect(res.status).toBe(500);
  });

  it("returns 401 when svix headers are missing", async () => {
    const r = new Request("http://localhost/api/webhooks/resend", {
      method: "POST",
      body: "{}",
    });
    const res = await POST(r);
    expect(res.status).toBe(401);
  });

  it("returns 401 when svix verify throws", async () => {
    mockVerify.mockImplementation(() => {
      throw new Error("bad sig");
    });
    const res = await POST(req({}));
    expect(res.status).toBe(401);
  });

  it("returns 400 for unhandled event types", async () => {
    mockVerify.mockReturnValue({
      type: "email.opened",
      created_at: new Date().toISOString(),
      data: { email_id: "x", to: ["a@b.com"] },
    });
    const res = await POST(req({}));
    expect(res.status).toBe(400);
  });

  it("on email.bounced: turns off both prefs and opts out invites", async () => {
    mockProfileLookup.mockReturnValue({ id: "u1" });
    mockVerify.mockReturnValue({
      type: "email.bounced",
      created_at: new Date().toISOString(),
      data: { email_id: "e1", to: ["mike@test.com"] },
    });
    const res = await POST(req({}));
    expect(res.status).toBe(200);
    expect(mockUpsertPrefs).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: "u1",
        personal_pulse_email_enabled: false,
        league_letter_email_enabled: false,
      }),
      expect.objectContaining({ onConflict: "user_id" }),
    );
    expect(mockUpdateInvites).toHaveBeenCalledWith(
      expect.objectContaining({
        patch: expect.objectContaining({ opted_out: true }),
        v: "mike@test.com",
      }),
    );
  });

  it("on email.complained: same destructive treatment as bounce", async () => {
    mockProfileLookup.mockReturnValue({ id: "u2" });
    mockVerify.mockReturnValue({
      type: "email.complained",
      created_at: new Date().toISOString(),
      data: { email_id: "e2", to: "alex@test.com" },
    });
    const res = await POST(req({}));
    expect(res.status).toBe(200);
    expect(mockUpsertPrefs).toHaveBeenCalled();
    expect(mockUpdateInvites).toHaveBeenCalled();
  });

  it("on email.delivery_delayed: logs to cron_errors only", async () => {
    mockVerify.mockReturnValue({
      type: "email.delivery_delayed",
      created_at: new Date().toISOString(),
      data: { email_id: "e3", to: ["mike@test.com"] },
    });
    const res = await POST(req({}));
    expect(res.status).toBe(200);
    expect(mockInsertCronErr).toHaveBeenCalledWith(
      expect.objectContaining({
        source: "resend_webhook",
        event_type: "email.delivery_delayed",
      }),
    );
    expect(mockUpsertPrefs).not.toHaveBeenCalled();
    expect(mockUpdateInvites).not.toHaveBeenCalled();
  });

  it("still opts out invites even if no profile matches the email", async () => {
    mockProfileLookup.mockReturnValue(null);
    mockVerify.mockReturnValue({
      type: "email.bounced",
      created_at: new Date().toISOString(),
      data: { email_id: "e4", to: ["ghost@test.com"] },
    });
    const res = await POST(req({}));
    expect(res.status).toBe(200);
    expect(mockUpsertPrefs).not.toHaveBeenCalled();
    expect(mockUpdateInvites).toHaveBeenCalled();
  });

  it("lowercases the email when matching invites", async () => {
    mockProfileLookup.mockReturnValue(null);
    mockVerify.mockReturnValue({
      type: "email.bounced",
      created_at: new Date().toISOString(),
      data: { email_id: "e5", to: ["MIKE@Test.COM"] },
    });
    await POST(req({}));
    expect(mockUpdateInvites).toHaveBeenCalledWith(
      expect.objectContaining({ v: "mike@test.com" }),
    );
  });

  it("handles array recipients (multiple to addresses)", async () => {
    mockProfileLookup.mockReturnValue(null);
    mockVerify.mockReturnValue({
      type: "email.bounced",
      created_at: new Date().toISOString(),
      data: { email_id: "e6", to: ["a@b.com", "c@d.com"] },
    });
    await POST(req({}));
    expect(mockUpdateInvites).toHaveBeenCalledTimes(2);
  });
});
