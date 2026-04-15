import Link from "next/link";
import { Masthead } from "@/components/layout/Masthead";
import { handleUnsubscribe } from "@/lib/unsubscribeHandler";
import { validKind } from "@/lib/unsubscribe";

export const dynamic = "force-dynamic";

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ t?: string; kind?: string; type?: string }>;
}) {
  const sp = await searchParams;
  const token = sp.t ?? "";
  const kind = validKind(sp.kind);
  const tokenType: "user" | "invite" = sp.type === "invite" ? "invite" : "user";

  const result = await handleUnsubscribe({ token, kind, tokenType });

  return (
    <div className="min-h-dvh flex items-center justify-center px-5">
      <div className="w-full max-w-md text-center">
        <div className="mb-8 flex justify-center">
          <Masthead size="md" />
        </div>
        <div className="bg-card border border-border p-8">
          {result.ok ? (
            <>
              <h1 className="font-display text-2xl font-bold mb-3">
                You&apos;re unsubscribed
              </h1>
              <p className="text-sm text-muted-foreground mb-4">
                {kindCopy(result.kind)}
                {result.email && (
                  <>
                    {" "}
                    for <strong className="text-foreground">{result.email}</strong>.
                  </>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                Changed your mind?{" "}
                <Link href="/settings" className="text-accent hover:underline">
                  Update preferences
                </Link>
                .
              </p>
            </>
          ) : (
            <>
              <h1 className="font-display text-2xl font-bold mb-3">
                Invalid or expired link
              </h1>
              <p className="text-sm text-muted-foreground">
                This unsubscribe link isn&apos;t recognized. If you&apos;re still receiving
                emails, contact us at{" "}
                <a
                  href="mailto:unsubscribe@thepresser.app"
                  className="text-accent hover:underline"
                >
                  unsubscribe@thepresser.app
                </a>
                .
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function kindCopy(kind: "personal_pulse" | "league_letter" | "all") {
  if (kind === "personal_pulse") return "You won't receive Personal Pulse emails";
  if (kind === "league_letter") return "You won't receive League Letter emails";
  return "You won't receive any emails from The Presser";
}
