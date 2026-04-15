import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeFakeSupabase, type FakeCalls } from "../helpers/fakeSupabase";

const state: { client: ReturnType<typeof makeFakeSupabase>["client"] | null; calls: FakeCalls | null } = {
  client: null,
  calls: null,
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => state.client,
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
}));

import { saveOnboarding } from "@/app/onboarding/actions";

describe("saveOnboarding", () => {
  beforeEach(() => {
    const fake = makeFakeSupabase({
      user: { id: "u1", email: "mike@test.com" },
    });
    state.client = fake.client;
    state.calls = fake.calls;
  });

  it("throws when no authenticated user", async () => {
    const fake = makeFakeSupabase({ user: null });
    state.client = fake.client;
    await expect(
      saveOnboarding({
        fantasyLeagues: [],
        nflTeams: [],
        notifications: {
          email_enabled: true,
          sms_enabled: false,
          send_time: "07:00",
          timezone: "America/New_York",
        },
      }),
    ).rejects.toThrow(/Not authenticated/);
  });

  it("upserts sleeper connection when provided", async () => {
    await saveOnboarding({
      sleeper: {
        sleeper_user_id: "s1",
        sleeper_username: "mike",
        avatar_url: null,
      },
      fantasyLeagues: [],
      nflTeams: [],
      notifications: {
        email_enabled: true,
        sms_enabled: false,
        send_time: "07:00",
        timezone: "America/New_York",
      },
    });
    const sleeperUpsert = state.calls!.upserts.find(
      (u) => u.table === "sleeper_connections",
    );
    expect(sleeperUpsert).toBeDefined();
    expect(sleeperUpsert!.rows).toMatchObject({
      user_id: "u1",
      sleeper_user_id: "s1",
    });
  });

  it("inserts fantasy and real_team leagues together", async () => {
    await saveOnboarding({
      fantasyLeagues: [
        {
          provider: "sleeper",
          provider_league_id: "sl1",
          league_name: "GG",
          season: "2025",
          personal_pulse_enabled: true,
          league_letter_enabled: false,
        },
      ],
      nflTeams: [
        {
          nfl_team: "NE",
          league_name: "New England Patriots",
          personal_pulse_enabled: true,
        },
      ],
      notifications: {
        email_enabled: true,
        sms_enabled: false,
        send_time: "07:00",
        timezone: "America/New_York",
      },
    });
    const leagueInsert = state.calls!.inserts.find(
      (i) => i.table === "leagues",
    );
    expect(leagueInsert).toBeDefined();
    const rows = leagueInsert!.rows as Array<{
      type: string;
      provider?: string;
      provider_league_id?: string | null;
      sleeper_league_id?: string | null;
      nfl_team?: string | null;
    }>;
    expect(rows).toHaveLength(2);
    const fantasy = rows.find((r) => r.type === "fantasy");
    expect(fantasy?.provider).toBe("sleeper");
    expect(fantasy?.provider_league_id).toBe("sl1");
    expect(fantasy?.sleeper_league_id).toBe("sl1");
    expect(rows.find((r) => r.type === "real_team")?.nfl_team).toBe("NE");
  });

  it("upserts notification_prefs with user preferences", async () => {
    await saveOnboarding({
      fantasyLeagues: [],
      nflTeams: [],
      notifications: {
        email_enabled: true,
        sms_enabled: true,
        send_time: "08:30",
        timezone: "America/Los_Angeles",
      },
    });
    const prefs = state.calls!.upserts.find(
      (u) => u.table === "notification_prefs",
    );
    expect(prefs!.rows).toMatchObject({
      user_id: "u1",
      send_time: "08:30",
      timezone: "America/Los_Angeles",
      sms_enabled: true,
    });
  });

  it("updates profile phone when provided", async () => {
    await saveOnboarding({
      fantasyLeagues: [],
      nflTeams: [],
      notifications: {
        email_enabled: true,
        sms_enabled: true,
        send_time: "07:00",
        timezone: "America/New_York",
        phone: "+15555550100",
      },
    });
    const profileUpdate = state.calls!.updates.find(
      (u) => u.table === "profiles",
    );
    expect(profileUpdate).toBeDefined();
    expect(profileUpdate!.patch).toMatchObject({ phone: "+15555550100" });
    expect(profileUpdate!.where).toMatchObject({ id: "u1" });
  });

  it("skips league insert when there are no leagues or teams", async () => {
    await saveOnboarding({
      fantasyLeagues: [],
      nflTeams: [],
      notifications: {
        email_enabled: true,
        sms_enabled: false,
        send_time: "07:00",
        timezone: "America/New_York",
      },
    });
    expect(
      state.calls!.inserts.find((i) => i.table === "leagues"),
    ).toBeUndefined();
  });
});
