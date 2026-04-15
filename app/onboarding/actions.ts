"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { FantasyProviderKind, LeagueLetterTone } from "@/types";

export type OnboardingPayload = {
  sleeper?: {
    sleeper_user_id: string;
    sleeper_username: string;
    avatar_url: string | null;
  };
  espn?: {
    swid: string;
    espn_s2: string;
    espn_user_id: string;
    espn_display_name: string | null;
  };
  fantasyLeagues: Array<{
    provider: FantasyProviderKind;
    provider_league_id: string;
    league_name: string;
    season: string;
    personal_pulse_enabled: boolean;
    league_letter_enabled: boolean;
    league_letter_tone?: LeagueLetterTone;
  }>;
  nflTeams: Array<{
    nfl_team: string;
    league_name: string;
    personal_pulse_enabled: boolean;
  }>;
  notifications: {
    email_enabled: boolean;
    sms_enabled: boolean;
    send_time: string;
    timezone: string;
    phone?: string;
  };
};

export async function saveOnboarding(payload: OnboardingPayload) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  if (payload.sleeper) {
    const { error } = await supabase.from("sleeper_connections").upsert(
      {
        user_id: user.id,
        sleeper_user_id: payload.sleeper.sleeper_user_id,
        sleeper_username: payload.sleeper.sleeper_username,
        avatar_url: payload.sleeper.avatar_url,
      },
      { onConflict: "user_id" },
    );
    if (error) {
      throw new Error(`Failed to save Sleeper connection: ${error.message}`);
    }
  }

  if (payload.espn) {
    const { error } = await supabase.from("espn_connections").upsert(
      {
        user_id: user.id,
        swid: payload.espn.swid,
        espn_s2: payload.espn.espn_s2,
        espn_user_id: payload.espn.espn_user_id,
        espn_display_name: payload.espn.espn_display_name,
      },
      { onConflict: "user_id" },
    );
    if (error) {
      throw new Error(`Failed to save ESPN connection: ${error.message}`);
    }
  }

  const season = new Date().getFullYear().toString();
  const leagueRows = [
    ...payload.fantasyLeagues.map((l) => ({
      user_id: user.id,
      type: "fantasy" as const,
      provider: l.provider,
      provider_league_id: l.provider_league_id,
      // Populate legacy sleeper_league_id for backwards compatibility while
      // downstream code migrates to provider_league_id.
      sleeper_league_id:
        l.provider === "sleeper" ? l.provider_league_id : null,
      nfl_team: null,
      league_name: l.league_name,
      season: l.season || season,
      personal_pulse_enabled: l.personal_pulse_enabled,
      league_letter_enabled: l.league_letter_enabled,
      league_letter_tone: l.league_letter_tone ?? "funny_savage",
    })),
    ...payload.nflTeams.map((t) => ({
      user_id: user.id,
      type: "real_team" as const,
      provider: "sleeper" as const,
      provider_league_id: null,
      sleeper_league_id: null,
      nfl_team: t.nfl_team,
      league_name: t.league_name,
      season,
      personal_pulse_enabled: t.personal_pulse_enabled,
      league_letter_enabled: false,
    })),
  ];

  if (leagueRows.length) {
    await supabase.from("leagues").insert(leagueRows);
  }

  await supabase.from("notification_prefs").upsert(
    {
      user_id: user.id,
      email_enabled: payload.notifications.email_enabled,
      sms_enabled: payload.notifications.sms_enabled,
      send_time: payload.notifications.send_time,
      timezone: payload.notifications.timezone,
    },
    { onConflict: "user_id" },
  );

  if (payload.notifications.phone) {
    await supabase
      .from("profiles")
      .update({ phone: payload.notifications.phone })
      .eq("id", user.id);
  }

  redirect("/dashboard");
}
