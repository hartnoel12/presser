"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

function isEmail(s: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

export async function addInvites(leagueId: string, rawEmails: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthenticated");

  // Ownership check first — RLS would block anyway, but surface a nicer error.
  const { data: league } = await supabase
    .from("leagues")
    .select("id")
    .eq("id", leagueId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!league) throw new Error("League not found");

  const emails = rawEmails
    .split(/[\s,;]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(isEmail);

  if (emails.length === 0) {
    throw new Error("No valid emails provided");
  }

  const rows = emails.map((email) => ({
    league_id: leagueId,
    email,
    added_by: user.id,
  }));

  const { error } = await supabase
    .from("league_invites")
    .upsert(rows, { onConflict: "league_id,email", ignoreDuplicates: true });
  if (error) throw error;

  revalidatePath(`/league/${leagueId}`);
  return { added: emails.length };
}

export async function removeInvite(inviteId: string, leagueId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthenticated");

  const { error } = await supabase
    .from("league_invites")
    .delete()
    .eq("id", inviteId);
  if (error) throw error;
  revalidatePath(`/league/${leagueId}`);
}
