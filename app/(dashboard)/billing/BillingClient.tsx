"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PlanTier } from "@/types";

type PlanSpec = {
  id: PlanTier;
  name: string;
  price: string;
  priceNote: string;
  features: string[];
  highlight?: boolean;
};

const PLANS: PlanSpec[] = [
  {
    id: "free",
    name: "Free",
    price: "$0",
    priceNote: "forever",
    features: ["1 league or team", "Daily Personal Pulse", "Email only"],
  },
  {
    id: "starter",
    name: "Starter",
    price: "$6",
    priceNote: "per month",
    features: [
      "Up to 3 leagues",
      "Daily Personal Pulse",
      "SMS delivery",
      "Email + SMS",
    ],
    highlight: true,
  },
  {
    id: "pro",
    name: "Pro",
    price: "$15",
    priceNote: "per month",
    features: [
      "Unlimited leagues",
      "1 League Letter",
      "Manager nicknames",
      "SMS delivery",
    ],
  },
  {
    id: "commish",
    name: "Commish",
    price: "$29",
    priceNote: "per month",
    features: [
      "Everything in Pro",
      "Unlimited League Letters",
      "Run every league you're in",
      "Priority support",
    ],
  },
];

export function BillingClient({
  currentPlan,
  hasCustomer,
  nextBillingDate,
}: {
  currentPlan: PlanTier;
  hasCustomer: boolean;
  nextBillingDate: string | null;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function upgrade(plan: "starter" | "pro") {
    setError(null);
    startTransition(async () => {
      try {
        const res = await fetch("/api/stripe/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plan }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Failed");
        window.location.href = data.url;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed");
      }
    });
  }

  function openPortal() {
    setError(null);
    startTransition(async () => {
      try {
        const res = await fetch("/api/stripe/portal", { method: "POST" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Failed");
        window.location.href = data.url;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed");
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="bg-card border border-border p-5 flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="text-xs uppercase tracking-[0.14em] text-muted-foreground mb-1">
            Current plan
          </div>
          <div className="flex items-center gap-3">
            <div className="font-display text-2xl font-bold capitalize">
              {currentPlan}
            </div>
            {nextBillingDate && (
              <div className="text-xs text-muted-foreground">
                Next billing: {nextBillingDate}
              </div>
            )}
          </div>
        </div>
        {hasCustomer && currentPlan !== "free" && (
          <Button variant="secondary" onClick={openPortal} disabled={pending}>
            Manage billing
          </Button>
        )}
      </div>

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        {PLANS.map((p) => (
          <div
            key={p.id}
            className={cn(
              "bg-card border p-5 relative",
              p.highlight ? "border-accent" : "border-border",
              currentPlan === p.id && "ring-1 ring-accent",
            )}
          >
            {p.highlight && (
              <div className="absolute -top-2.5 left-4">
                <Badge variant="accent">Most popular</Badge>
              </div>
            )}
            <div className="font-display text-lg font-bold">{p.name}</div>
            <div className="mt-2">
              <span className="font-display text-3xl font-bold">{p.price}</span>
              <span className="text-xs text-muted-foreground ml-1">
                {p.priceNote}
              </span>
            </div>
            <ul className="mt-4 space-y-1.5">
              {p.features.map((f) => (
                <li
                  key={f}
                  className="flex items-start gap-2 text-sm text-foreground"
                >
                  <Check className="h-4 w-4 text-accent shrink-0 mt-0.5" />
                  {f}
                </li>
              ))}
            </ul>
            <div className="mt-5">
              <TierButton
                currentPlan={currentPlan}
                target={p.id}
                hasCustomer={hasCustomer}
                highlight={!!p.highlight}
                pending={pending}
                onUpgrade={() => upgrade(p.id as "starter" | "pro")}
                onPortal={openPortal}
              />
            </div>
          </div>
        ))}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

// Direction of plan change — free=0, starter=1, pro=2.
const PLAN_RANK: Record<PlanTier, number> = {
  free: 0,
  starter: 1,
  pro: 2,
  commish: 3,
};

function TierButton({
  currentPlan,
  target,
  hasCustomer,
  highlight,
  pending,
  onUpgrade,
  onPortal,
}: {
  currentPlan: PlanTier;
  target: PlanTier;
  hasCustomer: boolean;
  highlight: boolean;
  pending: boolean;
  onUpgrade: () => void;
  onPortal: () => void;
}) {
  if (currentPlan === target) {
    return (
      <Button variant="secondary" className="w-full" disabled>
        Current plan
      </Button>
    );
  }

  const isUpgrade = PLAN_RANK[target] > PLAN_RANK[currentPlan];
  const isDowngrade = !isUpgrade;

  // Downgrades (including to free) always go through the Stripe portal so
  // Stripe handles prorations + cancellation flow.
  if (isDowngrade) {
    if (!hasCustomer) {
      return (
        <Button variant="ghost" className="w-full" disabled>
          —
        </Button>
      );
    }
    return (
      <Button
        variant="ghost"
        className="w-full"
        onClick={onPortal}
        disabled={pending}
      >
        Downgrade
      </Button>
    );
  }

  // Upgrade path — new subscription via checkout (or plan change via portal
  // once they're already a customer).
  return (
    <Button
      className="w-full"
      variant={highlight ? "primary" : "secondary"}
      disabled={pending}
      onClick={hasCustomer ? onPortal : onUpgrade}
    >
      Upgrade →
    </Button>
  );
}
