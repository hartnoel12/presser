import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { LeagueCard } from "@/components/league/LeagueCard";
import { AddCoverageButton } from "./AddCoverageButton";
import type { League, PlanTier, Newsletter } from "@/types";
import { Masthead } from "@/components/layout/Masthead";

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("plan_tier, email")
    .eq("id", user.id)
    .single();
  const plan: PlanTier = (profile?.plan_tier as PlanTier) ?? "free";
  const name = (profile?.email ?? user.email ?? "").split("@")[0];

  const { data: leagues } = await supabase
    .from("leagues")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("created_at", { ascending: true });

  const { data: lastBriefing } = await supabase
    .from("newsletters")
    .select("*")
    .eq("user_id", user.id)
    .not("sent_at", "is", null)
    .order("sent_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return (
    <div className="space-y-10">
      <div className="md:hidden">
        <Masthead size="sm" href={null} />
      </div>
      <section>
        <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight">
          {greeting()}, {name}.
        </h1>
        <p className="text-muted-foreground mt-1">Here&apos;s your Presser.</p>
      </section>

      <LastBriefing newsletter={lastBriefing as Newsletter | null} />

      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl font-bold">My coverage</h2>
          <AddCoverageButton
            planTier={plan}
            leagueCount={leagues?.length ?? 0}
          />
        </div>
        {leagues && leagues.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {(leagues as League[]).map((l) => (
              <LeagueCard key={l.id} league={l} planTier={plan} />
            ))}
          </div>
        ) : (
          <div className="bg-card border border-border p-8 text-center">
            <p className="text-muted-foreground text-sm">
              No coverage yet. Add a league or NFL team to start.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function LastBriefing({ newsletter }: { newsletter: Newsletter | null }) {
  if (!newsletter) {
    return (
      <section className="bg-card border border-border p-6">
        <div className="text-xs uppercase tracking-[0.14em] text-muted-foreground mb-2">
          Last briefing
        </div>
        <p className="text-sm text-muted-foreground">
          Your first briefing will arrive at your chosen send time.
        </p>
      </section>
    );
  }
  const preview = (newsletter.content_text ?? "")
    .split("\n")
    .filter(Boolean)
    .slice(1, 3)
    .join(" ")
    .slice(0, 180);
  return (
    <section className="bg-card border border-border p-6">
      <div className="text-xs uppercase tracking-[0.14em] text-muted-foreground mb-2">
        Last briefing ·{" "}
        {newsletter.sent_at &&
          new Date(newsletter.sent_at).toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })}
      </div>
      <h3 className="font-display text-xl font-bold mb-2">
        {newsletter.subject}
      </h3>
      <p className="text-sm text-muted-foreground line-clamp-2 mb-3">
        {preview}
      </p>
      <Link
        href={`/briefings/${newsletter.id}`}
        className="text-sm text-accent hover:underline"
      >
        Read full briefing →
      </Link>
    </section>
  );
}
