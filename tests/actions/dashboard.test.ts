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

import {
  addFantasyLeague,
  addNflTeam,
  removeLeague,
  updateLeagueToggles,
} from "@/app/(dashboard)/dashboard/actions";

function setup(opts: {
  plan?: "free" | "starter" | "pro" | "commish";
  leagueCount?: number;
  user?: { id: string; email?: string } | null;
}) {
  const user: { id: string; email?: string } | null =
    "user" in opts ? opts.user ?? null : { id: "u1", email: "mike@test.com" };
  const fake = makeFakeSupabase({
    user,
    tables: {
      profiles: { profile: { plan_tier: opts.plan ?? "free" } },
      leagues: { leagueCount: opts.leagueCount ?? 0 },
    },
  });
  state.client = fake.client;
  state.calls = fake.calls;
}

describe("addFantasyLeague plan-limit enforcement", () => {
  beforeEach(() => setup({}));

  it("throws for unauthenticated user", async () => {
    setup({ user: null });
    await expect(
      addFantasyLeague({
        provider_league_id: "s",
        league_name: "x",
        season: "2025",
      }),
    ).rejects.toThrow(/Unauthenticated/);
  });

  it("rejects when at free plan limit (1)", async () => {
    setup({ plan: "free", leagueCount: 1 });
    await expect(
      addFantasyLeague({
        provider_league_id: "s",
        league_name: "x",
        season: "2025",
      }),
    ).rejects.toThrow(/free limit reached/);
    expect(state.calls!.inserts).toHaveLength(0);
  });

  it("rejects when at starter plan limit (3)", async () => {
    setup({ plan: "starter", leagueCount: 3 });
    await expect(
      addFantasyLeague({
        provider_league_id: "s",
        league_name: "x",
        season: "2025",
      }),
    ).rejects.toThrow(/starter limit reached/);
  });

  it("allows pro plan unlimited leagues", async () => {
    setup({ plan: "pro", leagueCount: 99 });
    await addFantasyLeague({
      provider_league_id: "s",
      league_name: "x",
      season: "2025",
    });
    expect(state.calls!.inserts).toHaveLength(1);
    expect(state.calls!.inserts[0].table).toBe("leagues");
  });

  it("inserts league scoped to authenticated user_id", async () => {
    setup({ plan: "pro", leagueCount: 0 });
    await addFantasyLeague({
      provider_league_id: "sl1",
      league_name: "Gridiron",
      season: "2025",
    });
    expect(state.calls!.inserts[0].rows).toMatchObject({
      user_id: "u1",
      type: "fantasy",
      provider: "sleeper",
      provider_league_id: "sl1",
      sleeper_league_id: "sl1",
    });
  });
});

describe("addNflTeam plan-limit enforcement", () => {
  it("rejects when at free limit", async () => {
    setup({ plan: "free", leagueCount: 1 });
    await expect(addNflTeam("NE", "Patriots")).rejects.toThrow(/limit reached/);
  });

  it("inserts real_team row on success", async () => {
    setup({ plan: "starter", leagueCount: 0 });
    await addNflTeam("NE", "New England Patriots");
    expect(state.calls!.inserts[0].rows).toMatchObject({
      type: "real_team",
      nfl_team: "NE",
      league_name: "New England Patriots",
    });
  });
});

describe("removeLeague scoping", () => {
  it("deletes with both id and user_id constraints", async () => {
    setup({});
    await removeLeague("l1");
    expect(state.calls!.deletes).toHaveLength(1);
    expect(state.calls!.deletes[0]).toMatchObject({
      table: "leagues",
      where: { id: "l1", user_id: "u1" },
    });
  });

  it("throws for unauthenticated user", async () => {
    setup({ user: null });
    await expect(removeLeague("l1")).rejects.toThrow(/Unauthenticated/);
  });
});

describe("updateLeagueToggles", () => {
  it("updates with patch scoped to user", async () => {
    setup({});
    await updateLeagueToggles("l1", { personal_pulse_enabled: false });
    expect(state.calls!.updates).toHaveLength(1);
    expect(state.calls!.updates[0]).toMatchObject({
      table: "leagues",
      patch: { personal_pulse_enabled: false },
      where: { id: "l1", user_id: "u1" },
    });
  });

  it("rejects League Letter enable on free plan", async () => {
    setup({ plan: "free" });
    await expect(
      updateLeagueToggles("l1", { league_letter_enabled: true }),
    ).rejects.toThrow(/Pro feature/i);
    expect(state.calls!.updates).toHaveLength(0);
  });

  it("allows 1 League Letter on Pro (no others active)", async () => {
    setup({ plan: "pro", leagueCount: 0 });
    await updateLeagueToggles("l1", { league_letter_enabled: true });
    expect(state.calls!.updates).toHaveLength(1);
  });

  it("rejects a 2nd League Letter on Pro", async () => {
    setup({ plan: "pro", leagueCount: 1 });
    await expect(
      updateLeagueToggles("l2", { league_letter_enabled: true }),
    ).rejects.toThrow(/Commish/i);
  });

  it("allows unlimited League Letters on Commish", async () => {
    setup({ plan: "commish", leagueCount: 99 });
    await updateLeagueToggles("l_new", { league_letter_enabled: true });
    expect(state.calls!.updates).toHaveLength(1);
  });

  it("does not hit the gate when turning League Letter OFF", async () => {
    setup({ plan: "pro", leagueCount: 1 });
    await updateLeagueToggles("l1", { league_letter_enabled: false });
    expect(state.calls!.updates).toHaveLength(1);
  });
});
