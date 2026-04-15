"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { League, LeagueLetterTone, PlanTier } from "@/types";
import { PLAN_LIMITS } from "@/types";

export async function updateLeagueToggles(
  leagueId: string,
  patch: Partial<
    Pick<
      League,
      "personal_pulse_enabled" | "league_letter_enabled" | "league_letter_tone" | "league_name"
    >
  >,
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthenticated");

  // Plan gate: enabling League Letter is bounded by the plan's leagueLettersMax.
  // Pro caps at 1 active letter; Commish is unlimited.
  if (patch.league_letter_enabled === true) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("plan_tier")
      .eq("id", user.id)
      .single();
    const plan: PlanTier = (profile?.plan_tier as PlanTier) ?? "free";
    const limits = PLAN_LIMITS[plan];
    if (!limits.leagueLetter) {
      throw new Error(
        `League Letter is a Pro feature. Upgrade from ${plan} to enable it.`,
      );
    }
    // Count currently-enabled letters excluding this league (so a re-enable
    // of an already-on league is a no-op).
    const { count } = await supabase
      .from("leagues")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("league_letter_enabled", true)
      .neq("id", leagueId);
    const activeElsewhere = count ?? 0;
    if (activeElsewhere >= limits.leagueLettersMax) {
      throw new Error(
        `Your ${plan} plan allows ${limits.leagueLettersMax} active League Letter${
          limits.leagueLettersMax === 1 ? "" : "s"
        }. Upgrade to Commish for unlimited.`,
      );
    }
  }

  const { error } = await supabase
    .from("leagues")
    .update(patch)
    .eq("id", leagueId)
    .eq("user_id", user.id);
  if (error) throw error;

  revalidatePath("/dashboard");
  revalidatePath(`/league/${leagueId}`);
}

export async function updateLeagueTone(
  leagueId: string,
  tone: LeagueLetterTone,
) {
  return updateLeagueToggles(leagueId, { league_letter_tone: tone });
}

export async function updateLeagueName(leagueId: string, name: string) {
  return updateLeagueToggles(leagueId, { league_name: name });
}

export async function updateNicknames(
  leagueId: string,
  nicknames: Record<string, string>,
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthenticated");

  const { error } = await supabase
    .from("leagues")
    .update({ manager_nicknames: nicknames })
    .eq("id", leagueId)
    .eq("user_id", user.id);
  if (error) throw error;

  revalidatePath(`/league/${leagueId}`);
}

export async function removeLeague(leagueId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthenticated");

  const { error } = await supabase
    .from("leagues")
    .delete()
    .eq("id", leagueId)
    .eq("user_id", user.id);
  if (error) throw error;

  revalidatePath("/dashboard");
}

export async function addFantasyLeague(input: {
  provider?: "sleeper" | "espn";
  provider_league_id: string;
  league_name: string;
  season: string;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthenticated");

  const { data: profile } = await supabase
    .from("profiles")
    .select("plan_tier")
    .eq("id", user.id)
    .single();
  const plan: PlanTier = (profile?.plan_tier as PlanTier) ?? "free";

  const { count } = await supabase
    .from("leagues")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);
  if ((count ?? 0) >= PLAN_LIMITS[plan].leagues) {
    throw new Error(`Upgrade to add more leagues (${plan} limit reached).`);
  }

  const provider = input.provider ?? "sleeper";
  const { error } = await supabase.from("leagues").insert({
    user_id: user.id,
    type: "fantasy",
    provider,
    provider_league_id: input.provider_league_id,
    sleeper_league_id:
      provider === "sleeper" ? input.provider_league_id : null,
    league_name: input.league_name,
    season: input.season,
    personal_pulse_enabled: true,
    league_letter_enabled: false,
  });
  if (error) throw error;
  revalidatePath("/dashboard");
}

export async function addNflTeam(abbr: string, name: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthenticated");

  const { data: profile } = await supabase
    .from("profiles")
    .select("plan_tier")
    .eq("id", user.id)
    .single();
  const plan: PlanTier = (profile?.plan_tier as PlanTier) ?? "free";

  const { count } = await supabase
    .from("leagues")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);
  if ((count ?? 0) >= PLAN_LIMITS[plan].leagues) {
    throw new Error(`Upgrade to add more (${plan} limit reached).`);
  }

  const season = new Date().getFullYear().toString();
  const { error } = await supabase.from("leagues").insert({
    user_id: user.id,
    type: "real_team",
    nfl_team: abbr,
    league_name: name,
    season,
    personal_pulse_enabled: true,
  });
  if (error) throw error;
  revalidatePath("/dashboard");
}
