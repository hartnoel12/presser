import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { Masthead } from "@/components/layout/Masthead";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type Props = { params: Promise<{ token: string }> };

async function fetchByToken(token: string) {
  const admin = createServiceRoleClient();
  const { data } = await admin
    .from("newsletters")
    .select("subject, content_html, type, week_number, sent_at, created_at")
    .eq("share_token", token)
    .maybeSingle();
  return data;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const n = await fetchByToken(token);
  if (!n) return { title: "The Presser" };
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return {
    title: `${n.subject} · The Presser`,
    description: "A shared briefing from The Presser.",
    openGraph: {
      title: n.subject,
      description: "A shared briefing from The Presser.",
      url: `${appUrl}/l/${token}`,
      type: "article",
    },
    twitter: {
      card: "summary_large_image",
      title: n.subject,
      description: "A shared briefing from The Presser.",
    },
  };
}

export default async function SharedBriefingPage({ params }: Props) {
  const { token } = await params;
  const n = await fetchByToken(token);
  if (!n) notFound();

  const when = n.sent_at ?? n.created_at;

  return (
    <div className="min-h-dvh">
      <header className="border-b border-border">
        <div className="mx-auto max-w-2xl px-5 py-5 flex items-center justify-between">
          <Masthead size="sm" />
          <Link href="/signup">
            <Button size="sm" variant="outline">
              Start free →
            </Button>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[680px] px-5 py-10">
        <div className="flex items-center gap-2 mb-3">
          <Badge
            variant={n.type === "personal_pulse" ? "accent" : "outline"}
          >
            {n.type === "personal_pulse" ? "Personal Pulse" : "League Letter"}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {new Date(when).toLocaleString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </span>
          {n.week_number && (
            <span className="text-xs text-muted-foreground">
              · Week {n.week_number}
            </span>
          )}
        </div>
        <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight mb-6 border-b border-border pb-4">
          {n.subject}
        </h1>
        <article
          className="prose-editorial"
          dangerouslySetInnerHTML={{ __html: n.content_html }}
        />

        <aside className="mt-14 bg-card border border-accent p-6 text-center">
          <div className="text-xs uppercase tracking-[0.2em] text-accent mb-2">
            From The Presser
          </div>
          <h2 className="font-display text-2xl font-bold mb-2">
            Want your own briefing?
          </h2>
          <p className="text-sm text-muted-foreground mb-4 max-w-md mx-auto">
            Personalized AI-written sports briefings, filtered to your teams and
            your leagues. Free to try.
          </p>
          <Link href="/signup">
            <Button size="lg">Start free →</Button>
          </Link>
        </aside>
      </main>
    </div>
  );
}
