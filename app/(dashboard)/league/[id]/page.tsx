import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getLeagueUsers } from "@/lib/sleeper";
import type { League, LeagueInvite, PlanTier, SleeperLeagueUser } from "@/types";
import { LeagueSettingsClient } from "./LeagueSettingsClient";
import { LeaguematesList } from "@/components/league/LeaguematesList";

export default async function LeagueSettingsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: league } = await supabase
    .from("leagues")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!league) notFound();

  const { data: profile } = await supabase
    .from("profiles")
    .select("plan_tier")
    .eq("id", user.id)
    .single();
  const plan: PlanTier = (profile?.plan_tier as PlanTier) ?? "free";

  let managers: SleeperLeagueUser[] = [];
  if (league.type === "fantasy" && league.sleeper_league_id) {
    try {
      managers = await getLeagueUsers(league.sleeper_league_id);
    } catch {
      managers = [];
    }
  }

  const { data: invites } = await supabase
    .from("league_invites")
    .select("*")
    .eq("league_id", id)
    .order("created_at", { ascending: true });

  return (
    <div className="space-y-8">
      <Link
        href="/dashboard"
        className="inline-block text-sm text-muted-foreground hover:text-foreground"
      >
        ← Dashboard
      </Link>

      <LeagueSettingsClient
        league={league as League}
        managers={managers}
        planTier={plan}
      />

      {league.type === "fantasy" && (
        <LeaguematesList
          leagueId={id}
          invites={(invites ?? []) as LeagueInvite[]}
        />
      )}
    </div>
  );
}
