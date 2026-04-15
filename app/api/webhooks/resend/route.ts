// Resend webhook handler.
//
// Register at: https://resend.com/webhooks
// Endpoint URL to register: https://presser.ai/api/webhooks/resend
// Copy the webhook signing secret into RESEND_WEBHOOK_SECRET (.env.local).
//
// Subscribed events: email.bounced, email.complained, email.delivery_delayed.

import { NextResponse } from "next/server";
import { Webhook } from "svix";
import { createServiceRoleClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type ResendEventBase = {
  type: string;
  created_at: string;
  data: {
    email_id: string;
    to: string[] | string;
    from?: string;
    subject?: string;
  };
};

const HANDLED = new Set([
  "email.bounced",
  "email.complained",
  "email.delivery_delayed",
]);

async function killAllEmailForAddress(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  email: string,
) {
  const lower = email.toLowerCase();

  // 1. Find the matching profile (if any) and turn off both email types.
  const { data: profile } = await admin
    .from("profiles")
    .select("id")
    .ilike("email", lower)
    .maybeSingle();

  if (profile?.id) {
    await admin
      .from("notification_prefs")
      .upsert(
        {
          user_id: profile.id,
          personal_pulse_email_enabled: false,
          league_letter_email_enabled: false,
        },
        { onConflict: "user_id" },
      );
  }

  // 2. Opt out any league_invites with this email (citext column = case-insensitive).
  await admin
    .from("league_invites")
    .update({
      opted_out: true,
      opted_out_at: new Date().toISOString(),
    })
    .eq("email", lower);
}

export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Webhook not configured" }, { status: 500 });
  }

  const svixId = request.headers.get("svix-id");
  const svixTimestamp = request.headers.get("svix-timestamp");
  const svixSignature = request.headers.get("svix-signature");
  if (!svixId || !svixTimestamp || !svixSignature) {
    return NextResponse.json({ error: "Missing svix headers" }, { status: 401 });
  }

  const body = await request.text();
  const wh = new Webhook(secret);
  let evt: ResendEventBase;
  try {
    evt = wh.verify(body, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    }) as ResendEventBase;
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  if (!HANDLED.has(evt.type)) {
    return NextResponse.json({ error: `Unhandled event: ${evt.type}` }, { status: 400 });
  }

  const admin = createServiceRoleClient();
  const recipients = Array.isArray(evt.data.to) ? evt.data.to : [evt.data.to];

  try {
    if (evt.type === "email.bounced" || evt.type === "email.complained") {
      // A spam complaint is as damaging as a hard bounce — kill all email
      // for the address either way.
      for (const to of recipients) {
        if (to) await killAllEmailForAddress(admin, to);
      }
    } else if (evt.type === "email.delivery_delayed") {
      // Transient — log only, no profile action.
      await admin.from("cron_errors").insert({
        source: "resend_webhook",
        event_type: evt.type,
        message: `Delivery delayed for ${recipients.join(", ")}`,
        payload: evt as unknown as Record<string, unknown>,
      });
    }
  } catch (err) {
    // Log the failure but still return 200 so Resend doesn't retry forever.
    await admin.from("cron_errors").insert({
      source: "resend_webhook",
      event_type: evt.type,
      message:
        err instanceof Error
          ? `Handler error: ${err.message}`
          : "Handler error",
      payload: evt as unknown as Record<string, unknown>,
    });
  }

  return NextResponse.json({ ok: true });
}
