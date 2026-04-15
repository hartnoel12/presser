import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { fetchAndParseRSS } from "@/lib/rotowire";

export const runtime = "nodejs";

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const items = await fetchAndParseRSS();
  const supabase = createServiceRoleClient();

  const rows = items.map((i) => ({
    player_name: i.playerName,
    team: i.team,
    headline: i.headline,
    raw_text: i.rawText,
    source: "rotowire",
    published_at: i.publishedAt,
  }));

  const { error, count } = await supabase
    .from("player_news")
    .upsert(rows, { onConflict: "headline,published_at", count: "exact", ignoreDuplicates: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ inserted: count ?? 0, total: items.length });
}

export async function GET(request: Request) {
  return POST(request);
}
