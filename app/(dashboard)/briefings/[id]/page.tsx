import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { ShareButton } from "@/components/newsletter/ShareButton";

export default async function BriefingReaderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: newsletter } = await supabase
    .from("newsletters")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!newsletter) notFound();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/briefings"
          className="inline-block text-sm text-muted-foreground hover:text-foreground"
        >
          ← All briefings
        </Link>
        {newsletter.share_token && (
          <ShareButton shareToken={newsletter.share_token} />
        )}
      </div>

      <article className="mx-auto max-w-[680px]">
        <div className="flex items-center gap-2 mb-3">
          <Badge
            variant={newsletter.type === "personal_pulse" ? "accent" : "outline"}
          >
            {newsletter.type === "personal_pulse"
              ? "Personal Pulse"
              : "League Letter"}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {newsletter.sent_at
              ? new Date(newsletter.sent_at).toLocaleString(undefined, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })
              : ""}
          </span>
        </div>
        <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight mb-6 border-b border-border pb-4">
          {newsletter.subject}
        </h1>
        <div
          className="prose-editorial"
          dangerouslySetInnerHTML={{ __html: newsletter.content_html }}
        />
      </article>
    </div>
  );
}
