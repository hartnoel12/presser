import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { getCachedNFLPlayers } from "@/lib/sleeper";

export const runtime = "nodejs";
export const maxDuration = 60;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const supabase = createServiceRoleClient();
  const players = await getCachedNFLPlayers(supabase, { forceRefresh: true });
  return NextResponse.json({ refreshed: true, count: Object.keys(players).length });
}

export async function GET(request: Request) {
  return POST(request);
}
