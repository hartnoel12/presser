import Image from "next/image";
import { createClient } from "@/lib/supabase/server";
import { SettingsClient } from "./SettingsClient";
import type { NotificationPrefs, SleeperConnection, Profile, PlanTier } from "@/types";

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: prefs }, { data: sleeper }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("notification_prefs").select("*").eq("user_id", user.id).maybeSingle(),
    supabase
      .from("sleeper_connections")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  const plan: PlanTier = (profile?.plan_tier as PlanTier) ?? "free";

  return (
    <div className="space-y-8 max-w-2xl">
      <section>
        <h1 className="font-display text-3xl md:text-4xl font-bold">Settings</h1>
        <p className="text-muted-foreground mt-1">
          Tune your briefing delivery and account.
        </p>
      </section>

      <SettingsClient
        profile={profile as Profile}
        prefs={prefs as NotificationPrefs | null}
        plan={plan}
      />

      <section className="bg-card border border-border p-5">
        <h2 className="font-display text-lg font-bold mb-3">
          Connected accounts
        </h2>
        {sleeper ? (
          <div className="flex items-center gap-3">
            {sleeper.avatar_url && (
              <Image
                src={sleeper.avatar_url}
                alt=""
                width={40}
                height={40}
                className="border border-border"
                unoptimized
              />
            )}
            <div className="flex-1">
              <div className="text-sm font-medium">
                @{(sleeper as SleeperConnection).sleeper_username}
              </div>
              <div className="text-xs text-muted-foreground">
                Sleeper · connected
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No Sleeper account connected.
          </p>
        )}
      </section>
    </div>
  );
}
