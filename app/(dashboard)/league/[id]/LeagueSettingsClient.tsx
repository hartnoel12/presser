"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { League, LeagueLetterTone, PlanTier, SleeperLeagueUser } from "@/types";
import { PLAN_LIMITS } from "@/types";
import {
  updateLeagueName,
  updateLeagueToggles,
  updateLeagueTone,
  updateNicknames,
  removeLeague,
} from "@/app/(dashboard)/dashboard/actions";

const TONES: Array<{ id: LeagueLetterTone; label: string }> = [
  { id: "funny_savage", label: "Funny & Savage" },
  { id: "analytical_edge", label: "Analytical with Edge" },
  { id: "pure_chaos", label: "Pure Chaos" },
];

export function LeagueSettingsClient({
  league,
  managers,
  planTier,
}: {
  league: League;
  managers: SleeperLeagueUser[];
  planTier: PlanTier;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [name, setName] = useState(league.league_name);
  const [pp, setPp] = useState(league.personal_pulse_enabled);
  const [ll, setLl] = useState(league.league_letter_enabled);
  const [tone, setTone] = useState<LeagueLetterTone>(
    league.league_letter_tone ?? "funny_savage",
  );
  const [nicknames, setNicknames] = useState<Record<string, string>>(
    league.manager_nicknames ?? {},
  );
  const [confirmDelete, setConfirmDelete] = useState(false);

  const llAllowed = PLAN_LIMITS[planTier].leagueLetter;
  const nicknamesAllowed = PLAN_LIMITS[planTier].nicknames;

  function saveName() {
    if (name === league.league_name) return;
    startTransition(() => updateLeagueName(league.id, name));
  }

  function togglePp(v: boolean) {
    setPp(v);
    startTransition(() =>
      updateLeagueToggles(league.id, { personal_pulse_enabled: v }),
    );
  }

  function toggleLl(v: boolean) {
    setLl(v);
    startTransition(() =>
      updateLeagueToggles(league.id, { league_letter_enabled: v }),
    );
  }

  function pickTone(t: LeagueLetterTone) {
    setTone(t);
    startTransition(() => updateLeagueTone(league.id, t));
  }

  function saveNicknames() {
    startTransition(() => updateNicknames(league.id, nicknames));
  }

  return (
    <div className="space-y-8">
      <section>
        <div className="flex items-center gap-2 mb-2">
          <Badge variant="accent">
            {league.type === "fantasy" ? "Fantasy" : "NFL team"}
          </Badge>
        </div>
        <Label className="mb-1 block">League name</Label>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={saveName}
          className="max-w-md"
        />
      </section>

      <section className="bg-card border border-border p-5 space-y-4">
        <h2 className="font-display text-lg font-bold">Briefings</h2>
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-medium">Personal Pulse</div>
            <div className="text-xs text-muted-foreground">
              Daily AI briefing for your roster.
            </div>
          </div>
          <Switch checked={pp} onCheckedChange={togglePp} />
        </div>
        {league.type === "fantasy" && (
          <div className="pt-4 border-t border-border">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-sm font-medium flex items-center gap-2">
                  League Letter
                  {!llAllowed && <Badge variant="pro">Pro</Badge>}
                </div>
                <div className="text-xs text-muted-foreground">
                  Weekly recap with power rankings + league lore.
                </div>
              </div>
              <Switch
                checked={ll && llAllowed}
                disabled={!llAllowed}
                onCheckedChange={toggleLl}
              />
            </div>
            {ll && llAllowed && (
              <div>
                <Label className="mb-2 block">Tone</Label>
                <div className="flex flex-wrap gap-2">
                  {TONES.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => pickTone(t.id)}
                      className={cn(
                        "px-3 py-1.5 text-sm border transition-colors",
                        tone === t.id
                          ? "border-accent bg-accent/10 text-foreground"
                          : "border-border bg-muted text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {league.type === "fantasy" && managers.length > 0 && (
        <section className="bg-card border border-border p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold flex items-center gap-2">
              Manager nicknames
              {!nicknamesAllowed && <Badge variant="pro">Pro</Badge>}
            </h2>
            <Button
              size="sm"
              variant="secondary"
              disabled={!nicknamesAllowed}
              onClick={saveNicknames}
            >
              Save nicknames
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Give each manager a nickname for the League Letter.
          </p>
          <div className="space-y-2">
            {managers.map((m) => (
              <div
                key={m.user_id}
                className="flex items-center gap-3 py-2 border-b border-border last:border-0"
              >
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">
                    {m.display_name}
                  </div>
                  {m.metadata?.team_name && (
                    <div className="text-xs text-muted-foreground truncate">
                      {m.metadata.team_name}
                    </div>
                  )}
                </div>
                <Input
                  placeholder="nickname"
                  disabled={!nicknamesAllowed}
                  value={nicknames[m.user_id] ?? ""}
                  onChange={(e) =>
                    setNicknames({ ...nicknames, [m.user_id]: e.target.value })
                  }
                  className="max-w-[180px]"
                />
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="border border-destructive/30 p-5">
        <h2 className="font-display text-lg font-bold text-destructive">
          Danger zone
        </h2>
        <p className="text-sm text-muted-foreground mt-1 mb-4">
          Remove this league. This cannot be undone.
        </p>
        {confirmDelete ? (
          <div className="flex gap-2">
            <Button
              variant="destructive"
              onClick={() =>
                startTransition(async () => {
                  await removeLeague(league.id);
                  router.push("/dashboard");
                })
              }
            >
              Yes, remove
            </Button>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            variant="secondary"
            className="border-destructive/50 text-destructive"
            onClick={() => setConfirmDelete(true)}
          >
            Remove this league
          </Button>
        )}
      </section>
    </div>
  );
}
