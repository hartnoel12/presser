import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import type { Newsletter, NewsletterType, League } from "@/types";
import { BriefingFilters } from "./BriefingFilters";

export default async function BriefingsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: NewsletterType | "all"; league?: string }>;
}) {
  const sp = await searchParams;
  const type = sp.type ?? "all";
  const leagueId = sp.league ?? "all";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: leagues } = await supabase
    .from("leagues")
    .select("id, league_name, type, nfl_team")
    .eq("user_id", user.id);

  let q = supabase
    .from("newsletters")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });
  if (type !== "all") q = q.eq("type", type);
  if (leagueId !== "all") q = q.eq("league_id", leagueId);
  const { data: newsletters } = await q;

  return (
    <div className="space-y-8">
      <section>
        <h1 className="font-display text-3xl md:text-4xl font-bold">
          Briefings
        </h1>
        <p className="text-muted-foreground mt-1">
          Every Presser you&apos;ve received.
        </p>
      </section>

      <BriefingFilters
        type={type}
        leagueId={leagueId}
        leagues={(leagues ?? []) as Pick<League, "id" | "league_name" | "type" | "nfl_team">[]}
      />

      {(newsletters?.length ?? 0) === 0 ? (
        <div className="bg-card border border-border p-8 text-center">
          <p className="text-sm text-muted-foreground">
            No briefings yet — your first one sends at your chosen time.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {(newsletters as Newsletter[]).map((n) => (
            <BriefingCard key={n.id} newsletter={n} leagues={leagues ?? []} />
          ))}
        </div>
      )}
    </div>
  );
}

function BriefingCard({
  newsletter,
  leagues,
}: {
  newsletter: Newsletter;
  leagues: Array<{ id: string; league_name: string; type: string; nfl_team: string | null }>;
}) {
  const league = leagues.find((l) => l.id === newsletter.league_id);
  const snippet = (newsletter.content_text ?? "")
    .replace(/\n+/g, " ")
    .slice(0, 180);
  return (
    <Link
      href={`/briefings/${newsletter.id}`}
      className="block bg-card border border-border p-5 hover:border-accent/50 transition-colors"
    >
      <div className="flex items-center gap-2 mb-2">
        <Badge
          variant={
            newsletter.type === "personal_pulse" ? "accent" : "outline"
          }
        >
          {newsletter.type === "personal_pulse"
            ? "Personal Pulse"
            : "League Letter"}
        </Badge>
        {league && (
          <span className="text-xs text-muted-foreground">
            {league.type === "real_team" ? league.nfl_team : league.league_name}
          </span>
        )}
        <span className="ml-auto text-xs text-muted-foreground">
          {newsletter.sent_at &&
            new Date(newsletter.sent_at).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
            })}
        </span>
      </div>
      <h3 className="font-display text-lg font-bold mb-1.5">
        {newsletter.subject}
      </h3>
      <p className="text-sm text-muted-foreground line-clamp-2">{snippet}</p>
    </Link>
  );
}
