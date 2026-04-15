"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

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

export function StepThree({
  email,
  setEmail,
  phone,
  setPhone,
  sendTime,
  setSendTime,
  timezone,
  setTimezone,
  smsEnabled,
  setSmsEnabled,
  planTier,
}: {
  email: string;
  setEmail: (v: string) => void;
  phone: string;
  setPhone: (v: string) => void;
  sendTime: string;
  setSendTime: (v: string) => void;
  timezone: string;
  setTimezone: (v: string) => void;
  smsEnabled: boolean;
  setSmsEnabled: (v: boolean) => void;
  planTier: "free" | "starter" | "pro";
}) {
  const [sending, setSending] = useState(false);
  const [sampleStatus, setSampleStatus] = useState<string | null>(null);
  const smsAllowed = planTier !== "free";

  async function sendSample() {
    setSending(true);
    setSampleStatus(null);
    try {
      const res = await fetch("/api/newsletters/send-sample", { method: "POST" });
      if (!res.ok) throw new Error((await res.json()).error ?? "Failed");
      setSampleStatus("Sample sent. Check your inbox.");
    } catch (err) {
      setSampleStatus(err instanceof Error ? err.message : "Failed");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold mb-2">
          Delivery preferences
        </h2>
        <p className="text-sm text-muted-foreground">
          Where to send, and what time. Fantasy briefings fire Thursday
          mornings; NFL-team briefings fire the morning of game day. No
          noise on off-days.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="phone" className="flex items-center gap-2">
          Phone
          {!smsAllowed && <Badge variant="pro">Starter+</Badge>}
        </Label>
        <Input
          id="phone"
          type="tel"
          placeholder="+1 555 123 4567"
          disabled={!smsAllowed}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        {smsAllowed && (
          <label className="flex items-center gap-2 text-sm text-muted-foreground mt-2">
            <input
              type="checkbox"
              className="accent-[var(--accent)]"
              checked={smsEnabled}
              onChange={(e) => setSmsEnabled(e.target.checked)}
            />
            Also send briefings via SMS
          </label>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="send-time">Send time</Label>
          <select
            id="send-time"
            value={sendTime}
            onChange={(e) => setSendTime(e.target.value)}
            className="h-10 w-full bg-muted border border-border px-3 text-sm focus:border-accent focus:ring-1 focus:ring-accent outline-none"
          >
            {SEND_TIMES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="timezone">Timezone</Label>
          <select
            id="timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="h-10 w-full bg-muted border border-border px-3 text-sm focus:border-accent focus:ring-1 focus:ring-accent outline-none"
          >
            {TIMEZONES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="border-t border-border pt-5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={sendSample}
          disabled={sending}
        >
          {sending ? "Sending…" : "Send me a sample digest right now"}
        </Button>
        {sampleStatus && (
          <p className="mt-2 text-sm text-muted-foreground">{sampleStatus}</p>
        )}
      </div>
    </div>
  );
}
