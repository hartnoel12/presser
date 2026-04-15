import { createClient } from "@/lib/supabase/server";
import { stripe } from "@/lib/stripe";
import { BillingClient } from "./BillingClient";
import type { PlanTier } from "@/types";

export default async function BillingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("plan_tier, stripe_customer_id")
    .eq("id", user.id)
    .single();
  const plan: PlanTier = (profile?.plan_tier as PlanTier) ?? "free";

  let nextBillingDate: string | null = null;
  if (profile?.stripe_customer_id && plan !== "free") {
    try {
      const subs = await stripe().subscriptions.list({
        customer: profile.stripe_customer_id,
        status: "all",
        limit: 1,
      });
      const sub = subs.data[0];
      // Stripe API: items[0].current_period_end holds next renewal.
      const item = sub?.items.data[0];
      const periodEnd = item?.current_period_end;
      if (periodEnd) {
        nextBillingDate = new Date(periodEnd * 1000).toLocaleDateString();
      }
    } catch {
      nextBillingDate = null;
    }
  }

  return (
    <div className="space-y-8 max-w-3xl">
      <section>
        <h1 className="font-display text-3xl md:text-4xl font-bold">Billing</h1>
        <p className="text-muted-foreground mt-1">
          Manage your plan and subscription.
        </p>
      </section>
      <BillingClient
        currentPlan={plan}
        hasCustomer={!!profile?.stripe_customer_id}
        nextBillingDate={nextBillingDate}
      />
    </div>
  );
}
