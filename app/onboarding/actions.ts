"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { LeagueLetterTone } from "@/types";

export type OnboardingPayload = {
  sleeper?: {
    sleeper_user_id: string;
    sleeper_username: string;
    avatar_url: string | null;
  };
  fantasyLeagues: Array<{
    sleeper_league_id: string;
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
    await supabase.from("sleeper_connections").upsert(
      {
        user_id: user.id,
        sleeper_user_id: payload.sleeper.sleeper_user_id,
        sleeper_username: payload.sleeper.sleeper_username,
        avatar_url: payload.sleeper.avatar_url,
      },
      { onConflict: "user_id" },
    );
  }

  const season = new Date().getFullYear().toString();
  const leagueRows = [
    ...payload.fantasyLeagues.map((l) => ({
      user_id: user.id,
      type: "fantasy" as const,
      sleeper_league_id: l.sleeper_league_id,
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
