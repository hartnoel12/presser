"use client";

import { useEffect, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { Masthead } from "@/components/layout/Masthead";
import { Button } from "@/components/ui/button";
import {
  StepOne,
  type SleeperState,
  type EspnState,
} from "@/components/onboarding/StepOne";
import {
  StepTwo,
  type LeagueSelection,
  type TeamSelection,
} from "@/components/onboarding/StepTwo";
import { StepThree } from "@/components/onboarding/StepThree";
import { saveOnboarding } from "./actions";
import { cn } from "@/lib/utils";

export default function OnboardingPage() {
  const [step, setStep] = useState(1);
  const [followFantasy, setFollowFantasy] = useState(true);
  const [followTeams, setFollowTeams] = useState(false);
  const [sleeper, setSleeper] = useState<SleeperState | null>(null);
  const [espn, setEspn] = useState<EspnState | null>(null);
  const [selectedTeams, setSelectedTeams] = useState<string[]>([]);
  const [leagues, setLeagues] = useState<LeagueSelection[]>([]);
  const [teamSelections, setTeamSelections] = useState<TeamSelection[]>([]);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [sendTime, setSendTime] = useState("07:00");
  const [timezone, setTimezone] = useState("America/New_York");
  const [smsEnabled, setSmsEnabled] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const planTier: "free" | "starter" | "pro" = "free";

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      if (data.user?.email) setEmail(data.user.email);
    });
  }, []);

  const canNextFromStep1 =
    (followFantasy && (sleeper !== null || espn !== null)) ||
    (followTeams && selectedTeams.length > 0);

  const canNextFromStep2 =
    leagues.some((l) => l.selected) || teamSelections.length > 0;

  function finish() {
    setSaveError(null);
    startTransition(async () => {
      try {
        await saveOnboarding({
          sleeper: sleeper
            ? {
                sleeper_user_id: sleeper.sleeper_user_id,
                sleeper_username: sleeper.sleeper_username,
                avatar_url: sleeper.avatar_url,
              }
            : undefined,
          espn: espn
            ? {
                swid: espn.swid,
                espn_s2: espn.espn_s2,
                espn_user_id: espn.espn_user_id,
                espn_display_name: espn.espn_display_name,
              }
            : undefined,
          fantasyLeagues: leagues
            .filter((l) => l.selected)
            .map((l) => ({
              provider: l.provider,
              provider_league_id: l.provider_league_id,
              league_name: l.league_name,
              season: l.season,
              personal_pulse_enabled: l.personal_pulse_enabled,
              league_letter_enabled: l.league_letter_enabled,
            })),
          nflTeams: teamSelections,
          notifications: {
            email_enabled: true,
            sms_enabled: smsEnabled,
            send_time: sendTime,
            timezone,
            phone: phone || undefined,
          },
        });
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : "Failed to save");
      }
    });
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="border-b border-border">
        <div className="mx-auto max-w-2xl px-5 py-5 flex items-center justify-between">
          <Masthead size="sm" href={null} />
          <div className="flex items-center gap-1.5" aria-label="Progress">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className={cn(
                  "h-1 w-6 transition-colors",
                  step >= n ? "bg-accent" : "bg-border",
                )}
              />
            ))}
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-2xl px-5 py-8">
        {step === 1 && (
          <StepOne
            followFantasy={followFantasy}
            setFollowFantasy={setFollowFantasy}
            followTeams={followTeams}
            setFollowTeams={setFollowTeams}
            sleeper={sleeper}
            setSleeper={setSleeper}
            espn={espn}
            setEspn={setEspn}
            selectedTeams={selectedTeams}
            setSelectedTeams={setSelectedTeams}
          />
        )}
        {step === 2 && (
          <StepTwo
            sleeper={sleeper}
            espn={espn}
            selectedTeams={selectedTeams}
            leagues={leagues}
            setLeagues={setLeagues}
            teamSelections={teamSelections}
            setTeamSelections={setTeamSelections}
            planTier={planTier}
          />
        )}
        {step === 3 && (
          <StepThree
            email={email}
            setEmail={setEmail}
            phone={phone}
            setPhone={setPhone}
            sendTime={sendTime}
            setSendTime={setSendTime}
            timezone={timezone}
            setTimezone={setTimezone}
            smsEnabled={smsEnabled}
            setSmsEnabled={setSmsEnabled}
            planTier={planTier}
          />
        )}

        {saveError && (
          <p className="mt-4 text-sm text-destructive">{saveError}</p>
        )}

        <div className="mt-10 flex items-center justify-between border-t border-border pt-6">
          <Button
            variant="ghost"
            onClick={() => setStep(step - 1)}
            disabled={step === 1}
          >
            ← Back
          </Button>
          {step < 3 ? (
            <Button
              onClick={() => setStep(step + 1)}
              disabled={
                (step === 1 && !canNextFromStep1) ||
                (step === 2 && !canNextFromStep2)
              }
            >
              Next →
            </Button>
          ) : (
            <Button onClick={finish} disabled={pending}>
              {pending ? "Saving…" : "Finish setup →"}
            </Button>
          )}
        </div>
      </main>
    </div>
  );
}
