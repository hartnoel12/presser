"use client";

import { useState } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NFL_TEAMS } from "@/types";
import { cn } from "@/lib/utils";
import { Check } from "lucide-react";

export type SleeperState = {
  sleeper_user_id: string;
  sleeper_username: string;
  display_name: string;
  avatar_url: string | null;
};

export function StepOne({
  followFantasy,
  setFollowFantasy,
  followTeams,
  setFollowTeams,
  sleeper,
  setSleeper,
  selectedTeams,
  setSelectedTeams,
}: {
  followFantasy: boolean;
  setFollowFantasy: (v: boolean) => void;
  followTeams: boolean;
  setFollowTeams: (v: boolean) => void;
  sleeper: SleeperState | null;
  setSleeper: (v: SleeperState | null) => void;
  selectedTeams: string[];
  setSelectedTeams: (v: string[]) => void;
}) {
  const [username, setUsername] = useState(sleeper?.sleeper_username ?? "");
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  async function connectSleeper() {
    setConnectError(null);
    setConnecting(true);
    try {
      const res = await fetch("/api/sleeper/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed");
      setSleeper(data);
    } catch (err) {
      setConnectError(err instanceof Error ? err.message : "Failed");
    } finally {
      setConnecting(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-bold mb-2">
          What are you following?
        </h2>
        <p className="text-sm text-muted-foreground">
          Pick one or both. You can change this later.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setFollowFantasy(!followFantasy)}
          className={cn(
            "text-left p-5 border transition-colors",
            followFantasy
              ? "border-accent bg-accent/5"
              : "border-border bg-card hover:bg-muted",
          )}
        >
          <div className="flex items-center justify-between mb-2">
            <div className="font-display text-lg font-bold">
              Fantasy Leagues
            </div>
            {followFantasy && <Check className="h-4 w-4 text-accent" />}
          </div>
          <p className="text-sm text-muted-foreground">
            Connect Sleeper for personalized matchup intel.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFollowTeams(!followTeams)}
          className={cn(
            "text-left p-5 border transition-colors",
            followTeams
              ? "border-accent bg-accent/5"
              : "border-border bg-card hover:bg-muted",
          )}
        >
          <div className="flex items-center justify-between mb-2">
            <div className="font-display text-lg font-bold">My NFL Teams</div>
            {followTeams && <Check className="h-4 w-4 text-accent" />}
          </div>
          <p className="text-sm text-muted-foreground">
            Follow your real team. No account needed.
          </p>
        </button>
      </div>

      {followFantasy && (
        <div className="border-t border-border pt-6">
          <Label className="mb-2 block">Sleeper username</Label>
          {sleeper ? (
            <div className="flex items-center gap-3 p-3 bg-card border border-border">
              {sleeper.avatar_url && (
                <Image
                  src={sleeper.avatar_url}
                  alt=""
                  width={40}
                  height={40}
                  className="border border-border"
                  unoptimized
                />
              )}
              <div className="flex-1">
                <div className="font-medium text-sm">
                  {sleeper.display_name}
                </div>
                <div className="text-xs text-muted-foreground">
                  @{sleeper.sleeper_username}
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSleeper(null)}
              >
                Change
              </Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Input
                placeholder="your_sleeper_name"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
              <Button
                onClick={connectSleeper}
                disabled={!username || connecting}
              >
                {connecting ? "…" : "Connect"}
              </Button>
            </div>
          )}
          {connectError && (
            <p className="mt-2 text-sm text-destructive">{connectError}</p>
          )}
        </div>
      )}

      {followTeams && (
        <div className="border-t border-border pt-6">
          <Label className="mb-3 block">Pick your NFL teams</Label>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {NFL_TEAMS.map((team) => {
              const selected = selectedTeams.includes(team.abbr);
              return (
                <button
                  key={team.abbr}
                  type="button"
                  onClick={() =>
                    setSelectedTeams(
                      selected
                        ? selectedTeams.filter((t) => t !== team.abbr)
                        : [...selectedTeams, team.abbr],
                    )
                  }
                  className={cn(
                    "p-3 text-xs border transition-colors text-center",
                    selected
                      ? "border-accent bg-accent/10 text-foreground"
                      : "border-border bg-card text-muted-foreground hover:border-border hover:text-foreground",
                  )}
                >
                  <div className="font-display font-bold text-sm">
                    {team.abbr}
                  </div>
                  <div className="text-[10px] leading-tight mt-0.5">
                    {team.name.split(" ").slice(-1)[0]}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
