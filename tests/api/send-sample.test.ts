import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockGetAuthUser, mockSendEmail } = vi.hoisted(() => ({
  mockGetAuthUser: vi.fn(),
  mockSendEmail: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: mockGetAuthUser },
  }),
}));

vi.mock("@/lib/resend", () => ({
  sendEmail: mockSendEmail,
}));

import { POST } from "@/app/api/newsletters/send-sample/route";

describe("POST /api/newsletters/send-sample", () => {
  beforeEach(() => {
    mockGetAuthUser.mockReset();
    mockSendEmail.mockReset();
    process.env.RESEND_API_KEY = "re_test";
  });

  it("returns 401 when not signed in", async () => {
    mockGetAuthUser.mockResolvedValue({ data: { user: null } });
    const res = await POST();
    expect(res.status).toBe(401);
  });

  it("returns 500 when RESEND_API_KEY missing", async () => {
    mockGetAuthUser.mockResolvedValue({
      data: { user: { id: "u1", email: "mike@test.com" } },
    });
    delete process.env.RESEND_API_KEY;
    const res = await POST();
    expect(res.status).toBe(500);
  });

  it("sends an email and returns ok on success", async () => {
    mockGetAuthUser.mockResolvedValue({
      data: { user: { id: "u1", email: "mike@test.com" } },
    });
    mockSendEmail.mockResolvedValue({ id: "em_123" });
    const res = await POST();
    expect(res.status).toBe(200);
    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "mike@test.com",
        subject: expect.stringContaining("Presser"),
      }),
    );
  });

  it("returns 500 when Resend throws", async () => {
    mockGetAuthUser.mockResolvedValue({
      data: { user: { id: "u1", email: "mike@test.com" } },
    });
    mockSendEmail.mockRejectedValue(new Error("resend down"));
    const res = await POST();
    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.error).toContain("resend down");
  });
});
