"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Trash2, Lock } from "lucide-react";
import { updateLeagueToggles, removeLeague } from "@/app/(dashboard)/dashboard/actions";
import type { League, PlanTier } from "@/types";
import { PLAN_LIMITS } from "@/types";

export function LeagueCard({
  league,
  planTier,
}: {
  league: League;
  planTier: PlanTier;
}) {
  const [pp, setPp] = useState(league.personal_pulse_enabled);
  const [ll, setLl] = useState(league.league_letter_enabled);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const llAllowed = PLAN_LIMITS[planTier].leagueLetter;

  const title =
    league.type === "fantasy" ? league.league_name : league.nfl_team;

  async function togglePp(v: boolean) {
    setPp(v);
    startTransition(() =>
      updateLeagueToggles(league.id, {
        personal_pulse_enabled: v,
      }).catch(() => setPp(!v)),
    );
  }

  async function toggleLl(v: boolean) {
    setLl(v);
    startTransition(() =>
      updateLeagueToggles(league.id, {
        league_letter_enabled: v,
      }).catch(() => setLl(!v)),
    );
  }

  return (
    <div className="bg-card border border-border p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <Badge variant={league.type === "fantasy" ? "accent" : "outline"}>
              {league.type === "fantasy" ? "Fantasy" : "NFL team"}
            </Badge>
          </div>
          <div className="font-display text-lg font-bold truncate">
            {title}
          </div>
          <div className="text-xs text-muted-foreground mt-0.5">
            {league.type === "fantasy"
              ? `Season ${league.season}`
              : "Real team"}
          </div>
        </div>
        {confirming ? (
          <div className="flex flex-col gap-1.5 items-end">
            <div className="text-xs text-destructive">Delete?</div>
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant="destructive"
                disabled={pending}
                onClick={() =>
                  startTransition(() => removeLeague(league.id))
                }
              >
                Confirm
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setConfirming(false)}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setConfirming(true)}
            className="text-muted-foreground hover:text-destructive transition-colors"
            aria-label="Remove"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="space-y-2 text-sm">
        <div className="flex items-center justify-between">
          <span>Personal Pulse</span>
          <Switch checked={pp} onCheckedChange={togglePp} />
        </div>
        {league.type === "fantasy" && (
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              League Letter
              {!llAllowed && <Lock className="h-3 w-3 text-muted-foreground" />}
              {!llAllowed && <Badge variant="pro">Pro</Badge>}
            </span>
            <Switch
              checked={ll && llAllowed}
              disabled={!llAllowed}
              onCheckedChange={toggleLl}
            />
          </div>
        )}
      </div>

      {league.type === "fantasy" && (
        <div className="pt-3 border-t border-border">
          <Link
            href={`/league/${league.id}`}
            className="text-xs text-accent hover:underline"
          >
            Settings →
          </Link>
        </div>
      )}
    </div>
  );
}
