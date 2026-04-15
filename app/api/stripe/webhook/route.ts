import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe, priceIdToPlan } from "@/lib/stripe";
import { createServiceRoleClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

async function updatePlanByCustomer(
  customerId: string,
  planTier: "free" | "starter" | "pro" | "commish",
) {
  const supabase = createServiceRoleClient();
  await supabase
    .from("profiles")
    .update({ plan_tier: planTier, updated_at: new Date().toISOString() })
    .eq("stripe_customer_id", customerId);
}

export async function POST(request: Request) {
  const sig = request.headers.get("stripe-signature");
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!sig || !secret) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(body, sig, secret);
  } catch (err) {
    return NextResponse.json(
      { error: `Invalid signature: ${err instanceof Error ? err.message : "unknown"}` },
      { status: 400 },
    );
  }

  try {
    switch (event.type) {
      case "customer.subscription.created":
      case "customer.subscription.updated": {
        const sub = event.data.object as Stripe.Subscription;
        const priceId = sub.items.data[0]?.price.id;
        const plan = priceIdToPlan(priceId);
        const customerId =
          typeof sub.customer === "string" ? sub.customer : sub.customer.id;
        const effectivePlan =
          sub.status === "active" || sub.status === "trialing"
            ? plan
            : "free";
        await updatePlanByCustomer(customerId, effectivePlan);
        break;
      }
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const customerId =
          typeof sub.customer === "string" ? sub.customer : sub.customer.id;
        await updatePlanByCustomer(customerId, "free");
        break;
      }
    }
  } catch (err) {
    console.error("stripe webhook error", err);
    return NextResponse.json({ error: "Handler error" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
