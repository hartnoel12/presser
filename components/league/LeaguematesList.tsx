"use client";

import { useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { X, Mail } from "lucide-react";
import type { LeagueInvite } from "@/types";
import { addInvites, removeInvite } from "@/app/(dashboard)/league/[id]/invite-actions";

export function LeaguematesList({
  leagueId,
  invites,
}: {
  leagueId: string;
  invites: LeagueInvite[];
}) {
  const [emails, setEmails] = useState("");
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<string | null>(null);

  function add() {
    setStatus(null);
    startTransition(async () => {
      try {
        const { added } = await addInvites(leagueId, emails);
        setEmails("");
        setStatus(`${added} ${added === 1 ? "leaguemate" : "leaguemates"} added.`);
      } catch (err) {
        setStatus(err instanceof Error ? err.message : "Failed");
      }
    });
  }

  return (
    <section className="bg-card border border-border p-5 space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold">Leaguemates</h2>
        <p className="text-xs text-muted-foreground mt-1">
          Add emails to share the weekly League Letter. They&apos;ll get every
          letter you do, with a one-click unsubscribe in each email.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="leaguemate-emails">Add emails</Label>
        <div className="flex gap-2">
          <Input
            id="leaguemate-emails"
            placeholder="alex@email.com, sam@email.com"
            value={emails}
            onChange={(e) => setEmails(e.target.value)}
          />
          <Button onClick={add} disabled={!emails.trim() || pending}>
            {pending ? "…" : "Add"}
          </Button>
        </div>
        {status && (
          <p className="text-xs text-muted-foreground">{status}</p>
        )}
      </div>

      {invites.length > 0 && (
        <div className="border-t border-border pt-4 space-y-2">
          {invites.map((inv) => (
            <div
              key={inv.id}
              className="flex items-center gap-3 py-1.5"
            >
              <Mail className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-sm truncate">{inv.email}</div>
                {inv.opted_out && (
                  <div className="text-[10px] uppercase tracking-[0.14em] text-destructive">
                    Unsubscribed
                  </div>
                )}
              </div>
              <form
                action={async () => {
                  await removeInvite(inv.id, leagueId);
                }}
              >
                <button
                  type="submit"
                  className="text-muted-foreground hover:text-destructive"
                  aria-label={`Remove ${inv.email}`}
                >
                  <X className="h-4 w-4" />
                </button>
              </form>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
