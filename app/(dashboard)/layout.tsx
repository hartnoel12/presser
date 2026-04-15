import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Sidebar } from "@/components/layout/Sidebar";
import { MobileNav } from "@/components/layout/MobileNav";
import { VerifyEmailBanner } from "@/components/layout/VerifyEmailBanner";
import type { PlanTier } from "@/types";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("plan_tier, email")
    .eq("id", user.id)
    .single();

  const plan: PlanTier = (profile?.plan_tier as PlanTier) ?? "free";
  const email = profile?.email ?? user.email ?? "";
  const emailVerified = !!user.email_confirmed_at;

  return (
    <div className="min-h-dvh">
      <Sidebar email={email} plan={plan} />
      <main className="md:pl-[220px] pb-20 md:pb-0">
        {!emailVerified && <VerifyEmailBanner email={email} />}
        <div className="mx-auto max-w-5xl px-5 py-6 md:px-10 md:py-10">
          {children}
        </div>
      </main>
      <MobileNav />
    </div>
  );
}
