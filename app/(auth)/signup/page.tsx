"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Masthead } from "@/components/layout/Masthead";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setLoading(true);
    const supabase = createClient();
    const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/onboarding`,
      },
    });
    if (signUpErr) {
      setLoading(false);
      setError(signUpErr.message);
      return;
    }

    // If the Supabase project has "Confirm email" turned ON, signUp returns
    // a user but NO session — the user would be stuck at /login until they
    // clicked the email link. We bypass that by signing them in directly:
    // the password is correct, Supabase will mint a session even when the
    // email is unverified. They'll see a "Verify your email" banner on the
    // dashboard but can use the app immediately.
    if (!signUpData.session) {
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInErr) {
        setLoading(false);
        // Rare: some projects disallow unverified sign-in. Fall back to the
        // legacy "check your email" state.
        setError(
          "Account created. Check your email for a verification link, then sign in.",
        );
        return;
      }
    }

    setLoading(false);
    router.push("/onboarding");
    router.refresh();
  }

  return (
    <div className="min-h-dvh flex items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-10 flex justify-center">
          <Masthead size="lg" />
        </div>
        <div className="bg-card border border-border p-8">
          <h1 className="font-display text-2xl font-bold mb-1">
            Start your briefing
          </h1>
          <p className="text-sm text-muted-foreground mb-6">
            Free forever for one league. No credit card.
          </p>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                At least 8 characters.
              </p>
            </div>
            {error && (
              <p className="text-sm text-destructive">{error}</p>
            )}
            <Button type="submit" size="lg" className="w-full" disabled={loading}>
              {loading ? "Creating account…" : "Create account"}
            </Button>
          </form>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link href="/login" className="text-accent hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
