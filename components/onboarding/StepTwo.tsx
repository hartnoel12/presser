"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { SleeperLeague } from "@/types";
import type { SleeperState } from "./StepOne";
import { NFL_TEAMS } from "@/types";

export type LeagueSelection = {
  sleeper_league_id: string;
  league_name: string;
  season: string;
  selected: boolean;
  personal_pulse_enabled: boolean;
  league_letter_enabled: boolean;
};

export type TeamSelection = {
  nfl_team: string;
  league_name: string;
  personal_pulse_enabled: boolean;
};

export function StepTwo({
  sleeper,
  selectedTeams,
  leagues,
  setLeagues,
  teamSelections,
  setTeamSelections,
  planTier,
}: {
  sleeper: SleeperState | null;
  selectedTeams: string[];
  leagues: LeagueSelection[];
  setLeagues: (v: LeagueSelection[]) => void;
  teamSelections: TeamSelection[];
  setTeamSelections: (v: TeamSelection[]) => void;
  planTier: "free" | "starter" | "pro";
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTeamSelections(
      selectedTeams.map((abbr) => {
        const existing = teamSelections.find((t) => t.nfl_team === abbr);
        if (existing) return existing;
        const nflTeam = NFL_TEAMS.find((t) => t.abbr === abbr)!;
        return {
          nfl_team: abbr,
          league_name: nflTeam.name,
          personal_pulse_enabled: true,
        };
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTeams.join(",")]);

  useEffect(() => {
    if (!sleeper || leagues.length > 0) return;
    setLoading(true);
    setError(null);
    const season = new Date().getFullYear().toString();
    fetch(
      `https://api.sleeper.app/v1/user/${sleeper.sleeper_user_id}/leagues/nfl/${season}`,
    )
      .then((r) => {
        if (!r.ok) throw new Error(`Sleeper: ${r.status}`);
        return r.json() as Promise<SleeperLeague[]>;
      })
      .then((data) => {
        setLeagues(
          data.map((l, i) => ({
            sleeper_league_id: l.league_id,
            league_name: l.name,
            season: l.season,
            selected: i === 0,
            personal_pulse_enabled: true,
            league_letter_enabled: false,
          })),
        );
      })
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleeper?.sleeper_user_id]);

  const leagueLimit = planTier === "free" ? 1 : planTier === "starter" ? 3 : Infinity;
  const leagueLetterAllowed = planTier === "pro";

  function updateLeague(idx: number, patch: Partial<LeagueSelection>) {
    setLeagues(leagues.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  }

  function updateTeam(abbr: string, patch: Partial<TeamSelection>) {
    setTeamSelections(
      teamSelections.map((t) =>
        t.nfl_team === abbr ? { ...t, ...patch } : t,
      ),
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-bold mb-2">
          Select what to track
        </h2>
        <p className="text-sm text-muted-foreground">
          Turn on briefings for each league or team.
        </p>
      </div>

      {sleeper && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <Label>Your leagues</Label>
            <Badge variant="outline">
              {leagueLimit === Infinity
                ? "unlimited"
                : `${leagueLimit} on ${planTier}`}
            </Badge>
          </div>
          {loading && (
            <p className="text-sm text-muted-foreground">
              Fetching your leagues…
            </p>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="space-y-2">
            {leagues.map((l, i) => {
              const countSelected = leagues.filter((x) => x.selected).length;
              const atLimit = countSelected >= leagueLimit && !l.selected;
              return (
                <div
                  key={l.sleeper_league_id}
                  className={cn(
                    "p-4 border transition-colors",
                    l.selected
                      ? "border-accent bg-accent/5"
                      : "border-border bg-card",
                  )}
                >
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      className="accent-[var(--accent)] h-4 w-4"
                      checked={l.selected}
                      disabled={atLimit}
                      onChange={(e) =>
                        updateLeague(i, { selected: e.target.checked })
                      }
                    />
                    <div className="flex-1">
                      <div className="font-medium text-sm">{l.league_name}</div>
                      <div className="text-xs text-muted-foreground">
                        Season {l.season}
                      </div>
                    </div>
                    {atLimit && (
                      <Badge variant="pro">Upgrade for more</Badge>
                    )}
                  </label>
                  {l.selected && (
                    <div className="mt-3 pt-3 border-t border-border grid gap-2 text-sm">
                      <div className="flex items-center justify-between">
                        <span>Personal Pulse</span>
                        <Switch
                          checked={l.personal_pulse_enabled}
                          onCheckedChange={(v) =>
                            updateLeague(i, { personal_pulse_enabled: v })
                          }
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2">
                          League Letter
                          {!leagueLetterAllowed && (
                            <Badge variant="pro">Pro</Badge>
                          )}
                        </span>
                        <Switch
                          checked={l.league_letter_enabled && leagueLetterAllowed}
                          disabled={!leagueLetterAllowed}
                          onCheckedChange={(v) =>
                            updateLeague(i, { league_letter_enabled: v })
                          }
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {teamSelections.length > 0 && (
        <div className="border-t border-border pt-6">
          <Label className="mb-3 block">Your NFL teams</Label>
          <div className="space-y-2">
            {teamSelections.map((t) => {
              const nflTeam = NFL_TEAMS.find((n) => n.abbr === t.nfl_team)!;
              return (
                <div
                  key={t.nfl_team}
                  className="p-4 border border-border bg-card flex items-center justify-between"
                >
                  <div>
                    <div className="font-medium text-sm">{nflTeam.name}</div>
                    <div className="text-xs text-muted-foreground">
                      Personal Pulse
                    </div>
                  </div>
                  <Switch
                    checked={t.personal_pulse_enabled}
                    onCheckedChange={(v) =>
                      updateTeam(t.nfl_team, { personal_pulse_enabled: v })
                    }
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
