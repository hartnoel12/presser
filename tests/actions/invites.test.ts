import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeFakeSupabase, type FakeCalls } from "../helpers/fakeSupabase";

const state: { client: ReturnType<typeof makeFakeSupabase>["client"] | null; calls: FakeCalls | null } = {
  client: null,
  calls: null,
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => state.client,
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import { addInvites, removeInvite } from "@/app/(dashboard)/league/[id]/invite-actions";

function setup(opts?: {
  leagueExists?: boolean;
  user?: { id: string } | null;
}) {
  const leagueExists = opts?.leagueExists !== false;
  const user = "user" in (opts ?? {}) ? opts!.user ?? null : { id: "u1" };
  const fake = makeFakeSupabase({
    user,
    tables: {
      leagues: leagueExists ? { profile: { plan_tier: "pro" } } : {},
    },
  });
  state.client = fake.client;
  state.calls = fake.calls;

  // The league ownership check uses .maybeSingle() — return a row when exists.
  // Override the single/maybeSingle of the default fake to simulate match.
  const orig = fake.client.from;
  fake.client.from = (table: string) => {
    const chain = orig(table);
    if (table === "leagues") {
      const originalMaybeSingle = chain.maybeSingle;
      chain.maybeSingle = () =>
        Promise.resolve({
          data: leagueExists ? { id: "L1" } : null,
          error: null,
        });
      // reference to silence lint
      void originalMaybeSingle;
    }
    return chain;
  };
}

describe("addInvites", () => {
  beforeEach(() => setup());

  it("throws for unauthenticated user", async () => {
    setup({ user: null });
    await expect(addInvites("L1", "a@b.com")).rejects.toThrow(
      /Unauthenticated/,
    );
  });

  it("throws when league doesn't belong to user", async () => {
    setup({ leagueExists: false });
    await expect(addInvites("L1", "a@b.com")).rejects.toThrow(/not found/i);
  });

  it("throws when no valid emails are provided", async () => {
    await expect(addInvites("L1", "not-an-email, also-bad")).rejects.toThrow(
      /No valid emails/,
    );
  });

  it("parses comma, semicolon, and whitespace separators", async () => {
    const result = await addInvites(
      "L1",
      "alex@x.com, sam@y.com;  ryan@z.com\nmike@q.com",
    );
    expect(result.added).toBe(4);
    const upsert = state.calls!.upserts.find(
      (u) => u.table === "league_invites",
    );
    expect(upsert).toBeDefined();
    const rows = upsert!.rows as Array<{ email: string; league_id: string }>;
    expect(rows).toHaveLength(4);
    expect(rows.map((r) => r.email).sort()).toEqual(
      ["alex@x.com", "mike@q.com", "ryan@z.com", "sam@y.com"].sort(),
    );
    expect(rows.every((r) => r.league_id === "L1")).toBe(true);
  });

  it("lowercases all emails", async () => {
    await addInvites("L1", "ALEX@Example.COM");
    const upsert = state.calls!.upserts.find(
      (u) => u.table === "league_invites",
    );
    const rows = upsert!.rows as Array<{ email: string }>;
    expect(rows[0].email).toBe("alex@example.com");
  });
});

describe("removeInvite", () => {
  beforeEach(() => setup());

  it("deletes the invite row", async () => {
    await removeInvite("inv1", "L1");
    expect(state.calls!.deletes).toHaveLength(1);
    expect(state.calls!.deletes[0].table).toBe("league_invites");
  });

  it("throws for unauthenticated user", async () => {
    setup({ user: null });
    await expect(removeInvite("inv1", "L1")).rejects.toThrow(/Unauthenticated/);
  });
});
