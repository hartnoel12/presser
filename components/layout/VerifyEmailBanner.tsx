"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function VerifyEmailBanner({ email }: { email: string }) {
  const [dismissed, setDismissed] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (dismissed) return null;

  function resend() {
    setStatus(null);
    startTransition(async () => {
      const supabase = createClient();
      const { error } = await supabase.auth.resend({ type: "signup", email });
      if (error) setStatus(error.message);
      else setStatus("Verification email sent. Check your inbox.");
    });
  }

  return (
    <div className="bg-accent/10 border-b border-accent text-foreground">
      <div className="mx-auto max-w-5xl px-5 py-2.5 flex items-center gap-3 text-sm">
        <AlertTriangle className="h-4 w-4 text-accent shrink-0" />
        <div className="flex-1 min-w-0">
          <span className="font-medium">Verify your email</span>
          <span className="text-muted-foreground">
            {" — "}we sent a link to <strong className="text-foreground">{email}</strong>.
          </span>
        </div>
        <button
          onClick={resend}
          disabled={pending}
          className="text-xs text-accent hover:underline whitespace-nowrap"
        >
          {pending ? "Sending…" : "Resend"}
        </button>
        <button
          onClick={() => setDismissed(true)}
          aria-label="Dismiss"
          className="text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
        {status && (
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {status}
          </span>
        )}
      </div>
    </div>
  );
}
