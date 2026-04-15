"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";

export async function updateNotificationPrefs(patch: {
  personal_pulse_email_enabled?: boolean;
  league_letter_email_enabled?: boolean;
  sms_enabled?: boolean;
  send_time?: string;
  timezone?: string;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthenticated");

  const { error } = await supabase
    .from("notification_prefs")
    .upsert({ user_id: user.id, ...patch }, { onConflict: "user_id" });
  if (error) throw error;
  revalidatePath("/settings");
}

export async function updateUserEmail(email: string) {
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ email });
  if (error) throw new Error(error.message);
  revalidatePath("/settings");
}

export async function updateUserPassword(password: string) {
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new Error(error.message);
}

export async function connectSleeperAccount(input: {
  sleeper_user_id: string;
  sleeper_username: string;
  avatar_url: string | null;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthenticated");

  const { error } = await supabase.from("sleeper_connections").upsert(
    {
      user_id: user.id,
      sleeper_user_id: input.sleeper_user_id,
      sleeper_username: input.sleeper_username,
      avatar_url: input.avatar_url,
    },
    { onConflict: "user_id" },
  );
  if (error) {
    throw new Error(`Failed to save Sleeper connection: ${error.message}`);
  }
  revalidatePath("/settings");
}

export async function disconnectSleeperAccount() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthenticated");

  const { error } = await supabase
    .from("sleeper_connections")
    .delete()
    .eq("user_id", user.id);
  if (error) throw error;
  revalidatePath("/settings");
}

export async function connectEspnAccount(input: {
  swid: string;
  espn_s2: string;
  espn_user_id: string;
  espn_display_name: string | null;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthenticated");

  const { error } = await supabase.from("espn_connections").upsert(
    {
      user_id: user.id,
      swid: input.swid,
      espn_s2: input.espn_s2,
      espn_user_id: input.espn_user_id,
      espn_display_name: input.espn_display_name,
    },
    { onConflict: "user_id" },
  );
  if (error) {
    throw new Error(`Failed to save ESPN connection: ${error.message}`);
  }
  revalidatePath("/settings");
}

export async function disconnectEspnAccount() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthenticated");

  const { error } = await supabase
    .from("espn_connections")
    .delete()
    .eq("user_id", user.id);
  if (error) throw error;
  revalidatePath("/settings");
}

export async function deleteAccount() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthenticated");

  const admin = createServiceRoleClient();
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) throw new Error(error.message);
  await supabase.auth.signOut();
  redirect("/");
}
