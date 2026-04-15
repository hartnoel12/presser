import { describe, it, expect, vi, beforeEach } from "vitest";

type Patch = Record<string, boolean>;

const { mockProfileLookup, mockInviteLookup, mockUpsertPrefs, mockUpdateInvite } =
  vi.hoisted(() => ({
    mockProfileLookup: vi.fn(),
    mockInviteLookup: vi.fn(),
    mockUpsertPrefs: vi.fn(),
    mockUpdateInvite: vi.fn(),
  }));

vi.mock("@/lib/supabase/server", () => ({
  createServiceRoleClient: () => ({
    from: (table: string) => {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: mockProfileLookup() }),
            }),
          }),
        };
      }
      if (table === "notification_prefs") {
        return {
          upsert: (rows: Patch, opts?: { onConflict?: string }) => {
            mockUpsertPrefs(rows, opts);
            return Promise.resolve({ error: null });
          },
        };
      }
      if (table === "league_invites") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: mockInviteLookup() }),
            }),
          }),
          update: (patch: Patch) => ({
            eq: async () => {
              mockUpdateInvite(patch);
              return { error: null };
            },
          }),
        };
      }
      return {};
    },
  }),
}));

import { POST } from "@/app/api/unsubscribe/route";
import { handleUnsubscribe } from "@/lib/unsubscribeHandler";

function req(params: Record<string, string>) {
  const url = new URL("http://localhost/api/unsubscribe");
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  return new Request(url, { method: "POST" });
}

describe("POST /api/unsubscribe", () => {
  beforeEach(() => {
    mockProfileLookup.mockReset();
    mockInviteLookup.mockReset();
    mockUpsertPrefs.mockReset();
    mockUpdateInvite.mockReset();
  });

  it("returns 400 when token is missing", async () => {
    const res = await POST(req({}));
    expect(res.status).toBe(400);
  });

  it("returns 400 for an unknown user token", async () => {
    mockProfileLookup.mockReturnValue(null);
    const res = await POST(req({ t: "fake", kind: "all", type: "user" }));
    expect(res.status).toBe(400);
  });

  it("turns off only personal_pulse when kind=personal_pulse", async () => {
    mockProfileLookup.mockReturnValue({ id: "u1", email: "mike@test.com" });
    const res = await POST(
      req({ t: "good", kind: "personal_pulse", type: "user" }),
    );
    expect(res.status).toBe(200);
    expect(mockUpsertPrefs).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: "u1",
        personal_pulse_email_enabled: false,
      }),
      expect.anything(),
    );
    const patch = mockUpsertPrefs.mock.calls[0][0] as Patch;
    expect(patch.league_letter_email_enabled).toBeUndefined();
  });

  it("turns off both when kind=all", async () => {
    mockProfileLookup.mockReturnValue({ id: "u1", email: "mike@test.com" });
    await POST(req({ t: "good", kind: "all", type: "user" }));
    const patch = mockUpsertPrefs.mock.calls[0][0] as Patch;
    expect(patch.personal_pulse_email_enabled).toBe(false);
    expect(patch.league_letter_email_enabled).toBe(false);
  });

  it("marks an invite opted_out for invite tokens", async () => {
    mockInviteLookup.mockReturnValue({ id: "inv1", email: "alex@test.com" });
    const res = await POST(
      req({ t: "invtoken", kind: "league_letter", type: "invite" }),
    );
    expect(res.status).toBe(200);
    expect(mockUpdateInvite).toHaveBeenCalledWith(
      expect.objectContaining({ opted_out: true }),
    );
  });
});

describe("handleUnsubscribe direct", () => {
  beforeEach(() => {
    mockProfileLookup.mockReset();
    mockInviteLookup.mockReset();
    mockUpsertPrefs.mockReset();
    mockUpdateInvite.mockReset();
  });

  it("returns ok:false when token is missing", async () => {
    const r = await handleUnsubscribe({
      token: "",
      kind: "all",
      tokenType: "user",
    });
    expect(r.ok).toBe(false);
  });

  it("returns the email on success for user tokens", async () => {
    mockProfileLookup.mockReturnValue({ id: "u1", email: "mike@test.com" });
    const r = await handleUnsubscribe({
      token: "good",
      kind: "all",
      tokenType: "user",
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.email).toBe("mike@test.com");
  });
});
