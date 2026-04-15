"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { NFL_TEAMS, PLAN_LIMITS, type PlanTier } from "@/types";
import { createClient } from "@/lib/supabase/client";
import { addFantasyLeague, addNflTeam } from "@/app/(dashboard)/dashboard/actions";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";

type Tab = "fantasy" | "team";
type FantasyLeague = {
  league_id: string;
  name: string;
  season: string;
};

export function AddLeagueModal({
  open,
  onClose,
  planTier,
  leagueCount,
}: {
  open: boolean;
  onClose: () => void;
  planTier: PlanTier;
  leagueCount: number;
}) {
  const [tab, setTab] = useState<Tab>("fantasy");
  const [sleeperUsername, setSleeperUsername] = useState("");
  const [sleeperUserId, setSleeperUserId] = useState<string | null>(null);
  const [leagues, setLeagues] = useState<FantasyLeague[]>([]);
  const [loadingLeagues, setLoadingLeagues] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    const supabase = createClient();
    supabase
      .from("sleeper_connections")
      .select("sleeper_user_id, sleeper_username")
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setSleeperUsername(data.sleeper_username);
          setSleeperUserId(data.sleeper_user_id);
        }
      });
  }, [open]);

  useEffect(() => {
    if (tab !== "fantasy" || !sleeperUserId) return;
    setLoadingLeagues(true);
    const season = new Date().getFullYear().toString();
    fetch(
      `https://api.sleeper.app/v1/user/${sleeperUserId}/leagues/nfl/${season}`,
    )
      .then((r) => r.json())
      .then((data: FantasyLeague[]) => setLeagues(data))
      .catch((e) => setError(String(e)))
      .finally(() => setLoadingLeagues(false));
  }, [tab, sleeperUserId]);

  const limit = PLAN_LIMITS[planTier].leagues;
  const atLimit = leagueCount >= limit;

  if (!open) return null;

  function connect() {
    setError(null);
    startTransition(async () => {
      try {
        const res = await fetch("/api/sleeper/connect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: sleeperUsername }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Failed");
        setSleeperUserId(data.sleeper_user_id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed");
      }
    });
  }

  function addLeague(l: FantasyLeague) {
    setError(null);
    startTransition(async () => {
      try {
        await addFantasyLeague({
          provider: "sleeper",
          provider_league_id: l.league_id,
          league_name: l.name,
          season: l.season,
        });
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed");
      }
    });
  }

  function addTeam(abbr: string, name: string) {
    setError(null);
    startTransition(async () => {
      try {
        await addNflTeam(abbr, name);
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed");
      }
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-end md:items-center justify-center p-0 md:p-6"
      onClick={onClose}
    >
      <div
        className="bg-card border border-border w-full max-w-lg max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-border sticky top-0 bg-card">
          <div>
            <h2 className="font-display text-xl font-bold">Add coverage</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {atLimit
                ? `On ${planTier} you're at the limit.`
                : `${leagueCount} / ${limit === Infinity ? "∞" : limit} used on ${planTier}.`}
            </p>
          </div>
          <button onClick={onClose} aria-label="Close">
            <X className="h-5 w-5 text-muted-foreground hover:text-foreground" />
          </button>
        </div>

        {atLimit ? (
          <div className="p-6">
            <p className="text-sm text-muted-foreground mb-4">
              Upgrade your plan to add more.
            </p>
            <a
              href="/billing"
              className="inline-flex h-10 items-center px-4 bg-accent text-accent-foreground text-sm font-medium"
            >
              See plans →
            </a>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 border-b border-border">
              <button
                className={cn(
                  "py-3 text-sm font-medium transition-colors",
                  tab === "fantasy"
                    ? "text-foreground border-b-2 border-accent -mb-px"
                    : "text-muted-foreground",
                )}
                onClick={() => setTab("fantasy")}
              >
                Fantasy league
              </button>
              <button
                className={cn(
                  "py-3 text-sm font-medium transition-colors",
                  tab === "team"
                    ? "text-foreground border-b-2 border-accent -mb-px"
                    : "text-muted-foreground",
                )}
                onClick={() => setTab("team")}
              >
                NFL team
              </button>
            </div>

            <div className="p-5">
              {tab === "fantasy" ? (
                <div className="space-y-4">
                  {!sleeperUserId ? (
                    <div className="space-y-2">
                      <Label>Sleeper username</Label>
                      <div className="flex gap-2">
                        <Input
                          value={sleeperUsername}
                          onChange={(e) => setSleeperUsername(e.target.value)}
                        />
                        <Button onClick={connect} disabled={pending}>
                          Connect
                        </Button>
                      </div>
                    </div>
                  ) : loadingLeagues ? (
                    <p className="text-sm text-muted-foreground">
                      Fetching leagues…
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {leagues.map((l) => (
                        <button
                          key={l.league_id}
                          onClick={() => addLeague(l)}
                          disabled={pending}
                          className="w-full text-left p-3 border border-border bg-muted/30 hover:border-accent transition-colors"
                        >
                          <div className="font-medium text-sm">{l.name}</div>
                          <div className="text-xs text-muted-foreground">
                            Season {l.season}
                          </div>
                        </button>
                      ))}
                      {leagues.length === 0 && (
                        <p className="text-sm text-muted-foreground">
                          No leagues found for this season.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {NFL_TEAMS.map((t) => (
                    <button
                      key={t.abbr}
                      disabled={pending}
                      onClick={() => addTeam(t.abbr, t.name)}
                      className="p-3 text-center border border-border bg-muted/30 hover:border-accent transition-colors"
                    >
                      <div className="font-display font-bold text-sm">
                        {t.abbr}
                      </div>
                      <div className="text-[10px] text-muted-foreground leading-tight">
                        {t.name.split(" ").slice(-1)[0]}
                      </div>
                    </button>
                  ))}
                </div>
              )}
              {error && (
                <p className="mt-3 text-sm text-destructive">{error}</p>
              )}
              {leagueCount === 0 && (
                <p className="mt-4 text-xs text-muted-foreground">
                  <Badge variant="outline">Tip</Badge> Follow one league to get
                  a daily briefing.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
