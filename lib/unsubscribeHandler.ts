import { createServiceRoleClient } from "@/lib/supabase/server";
import type { UnsubscribeKind } from "@/types";

type HandleResult =
  | { ok: true; email?: string; kind: UnsubscribeKind; target: "user" | "invite" }
  | { ok: false; reason: "invalid-token" | "not-found" };

export async function handleUnsubscribe({
  token,
  kind,
  tokenType,
}: {
  token: string;
  kind: UnsubscribeKind;
  tokenType: "user" | "invite";
}): Promise<HandleResult> {
  if (!token) return { ok: false, reason: "invalid-token" };
  const admin = createServiceRoleClient();

  if (tokenType === "invite") {
    const { data: invite } = await admin
      .from("league_invites")
      .select("id, email")
      .eq("invite_token", token)
      .maybeSingle();
    if (!invite) return { ok: false, reason: "not-found" };
    await admin
      .from("league_invites")
      .update({ opted_out: true, opted_out_at: new Date().toISOString() })
      .eq("id", invite.id);
    return { ok: true, email: invite.email, kind, target: "invite" };
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("id, email")
    .eq("unsubscribe_token", token)
    .maybeSingle();
  if (!profile) return { ok: false, reason: "not-found" };

  const patch: Record<string, boolean> = {};
  if (kind === "personal_pulse") patch.personal_pulse_email_enabled = false;
  else if (kind === "league_letter") patch.league_letter_email_enabled = false;
  else {
    patch.personal_pulse_email_enabled = false;
    patch.league_letter_email_enabled = false;
  }

  await admin
    .from("notification_prefs")
    .upsert(
      { user_id: profile.id, ...patch },
      { onConflict: "user_id" },
    );

  return { ok: true, email: profile.email, kind, target: "user" };
}
