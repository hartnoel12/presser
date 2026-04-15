import { createClient } from "@/lib/supabase/server";
import { SettingsClient } from "./SettingsClient";
import { ConnectedAccounts } from "./ConnectedAccounts";
import type {
  EspnConnection,
  NotificationPrefs,
  SleeperConnection,
  Profile,
  PlanTier,
} from "@/types";

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: prefs }, { data: sleeper }, { data: espn }] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).single(),
      supabase
        .from("notification_prefs")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("sleeper_connections")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("espn_connections")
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
        <ConnectedAccounts
          initialSleeper={sleeper as SleeperConnection | null}
          initialEspn={espn as EspnConnection | null}
        />
      </section>
    </div>
  );
}
