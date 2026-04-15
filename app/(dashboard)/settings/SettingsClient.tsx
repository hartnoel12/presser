"use client";

import { useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { NotificationPrefs, Profile, PlanTier } from "@/types";
import { PLAN_LIMITS } from "@/types";
import {
  deleteAccount,
  updateNotificationPrefs,
  updateUserEmail,
  updateUserPassword,
} from "./actions";

const SEND_TIMES = [
  "05:00", "05:30", "06:00", "06:30", "07:00",
  "07:30", "08:00", "08:30", "09:00", "09:30", "10:00",
];

const TIMEZONES = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Phoenix",
  "America/Los_Angeles",
  "America/Anchorage",
  "Pacific/Honolulu",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Tokyo",
  "Australia/Sydney",
];

export function SettingsClient({
  profile,
  prefs,
  plan,
}: {
  profile: Profile;
  prefs: NotificationPrefs | null;
  plan: PlanTier;
}) {
  const [, startTransition] = useTransition();
  const [email, setEmail] = useState(profile.email);
  const [password, setPassword] = useState("");
  const [sendTime, setSendTime] = useState(prefs?.send_time ?? "07:00");
  const [timezone, setTimezone] = useState(prefs?.timezone ?? "America/New_York");
  const [ppEnabled, setPpEnabled] = useState(
    prefs?.personal_pulse_email_enabled ?? true,
  );
  const [llEnabled, setLlEnabled] = useState(
    prefs?.league_letter_email_enabled ?? true,
  );
  const [smsEnabled, setSmsEnabled] = useState(prefs?.sms_enabled ?? false);
  const [status, setStatus] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const smsAllowed = PLAN_LIMITS[plan].sms;

  function savePrefs(patch: Parameters<typeof updateNotificationPrefs>[0]) {
    startTransition(() =>
      updateNotificationPrefs(patch).catch((e) => setStatus(String(e))),
    );
  }

  return (
    <>
      <section className="bg-card border border-border p-5 space-y-4">
        <h2 className="font-display text-lg font-bold">Notifications</h2>

        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-medium">Personal Pulse emails</div>
            <div className="text-xs text-muted-foreground">
              Thursdays for fantasy, game-day for your NFL teams.
            </div>
          </div>
          <Switch
            checked={ppEnabled}
            onCheckedChange={(v) => {
              setPpEnabled(v);
              savePrefs({ personal_pulse_email_enabled: v });
            }}
          />
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-border">
          <div>
            <div className="text-sm font-medium">League Letter emails</div>
            <div className="text-xs text-muted-foreground">
              Weekly league recap.
            </div>
          </div>
          <Switch
            checked={llEnabled}
            onCheckedChange={(v) => {
              setLlEnabled(v);
              savePrefs({ league_letter_email_enabled: v });
            }}
          />
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-border">
          <div>
            <div className="text-sm font-medium flex items-center gap-2">
              SMS {!smsAllowed && <Badge variant="pro">Starter+</Badge>}
            </div>
            <div className="text-xs text-muted-foreground">
              Also send briefings as text messages.
            </div>
          </div>
          <Switch
            checked={smsEnabled && smsAllowed}
            disabled={!smsAllowed}
            onCheckedChange={(v) => {
              setSmsEnabled(v);
              savePrefs({ sms_enabled: v });
            }}
          />
        </div>

        <div className="grid grid-cols-2 gap-3 pt-4 border-t border-border">
          <div className="space-y-1.5">
            <Label>Send time</Label>
            <select
              value={sendTime}
              onChange={(e) => {
                setSendTime(e.target.value);
                savePrefs({ send_time: e.target.value });
              }}
              className="h-10 w-full bg-muted border border-border px-3 text-sm outline-none focus:border-accent"
            >
              {SEND_TIMES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Timezone</Label>
            <select
              value={timezone}
              onChange={(e) => {
                setTimezone(e.target.value);
                savePrefs({ timezone: e.target.value });
              }}
              className="h-10 w-full bg-muted border border-border px-3 text-sm outline-none focus:border-accent"
            >
              {TIMEZONES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <section className="bg-card border border-border p-5 space-y-4">
        <h2 className="font-display text-lg font-bold">Account</h2>
        <div className="space-y-1.5">
          <Label>Email</Label>
          <div className="flex gap-2">
            <Input value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button
              variant="secondary"
              onClick={() =>
                startTransition(async () => {
                  try {
                    await updateUserEmail(email);
                    setStatus("Check your inbox to confirm the new email.");
                  } catch (e) {
                    setStatus(e instanceof Error ? e.message : String(e));
                  }
                })
              }
            >
              Update
            </Button>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>New password</Label>
          <div className="flex gap-2">
            <Input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button
              variant="secondary"
              disabled={password.length < 8}
              onClick={() =>
                startTransition(async () => {
                  try {
                    await updateUserPassword(password);
                    setPassword("");
                    setStatus("Password updated.");
                  } catch (e) {
                    setStatus(e instanceof Error ? e.message : String(e));
                  }
                })
              }
            >
              Change
            </Button>
          </div>
        </div>
        {status && (
          <p className="text-sm text-muted-foreground">{status}</p>
        )}
      </section>

      <section className="border border-destructive/30 p-5">
        <h2 className="font-display text-lg font-bold text-destructive">
          Danger zone
        </h2>
        <p className="text-sm text-muted-foreground mt-1 mb-4">
          Delete your account. This permanently removes your data.
        </p>
        {confirmDelete ? (
          <div className="flex gap-2">
            <Button
              variant="destructive"
              onClick={() => startTransition(() => deleteAccount())}
            >
              Permanently delete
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
            Delete account
          </Button>
        )}
      </section>
    </>
  );
}
