import Stripe from "stripe";

let _client: Stripe | null = null;
export function stripe() {
  if (!_client) {
    _client = new Stripe(process.env.STRIPE_SECRET_KEY!);
  }
  return _client;
}

import type { PlanTier } from "@/types";

export function priceIdToPlan(priceId: string | null | undefined): PlanTier {
  if (!priceId) return "free";
  if (priceId === process.env.STRIPE_STARTER_PRICE_ID) return "starter";
  if (priceId === process.env.STRIPE_PRO_PRICE_ID) return "pro";
  if (priceId === process.env.STRIPE_COMMISH_PRICE_ID) return "commish";
  return "free";
}
