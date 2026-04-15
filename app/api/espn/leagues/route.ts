import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { makeEspnProvider } from "@/lib/fantasy/espn";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  }
  const body = (await request.json()) as { season?: string };
  const season = body.season ?? new Date().getFullYear().toString();

  const { data: conn } = await supabase
    .from("espn_connections")
    .select("swid, espn_s2")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!conn?.swid || !conn?.espn_s2) {
    return NextResponse.json(
      { error: "ESPN account not connected" },
      { status: 400 },
    );
  }

  const provider = makeEspnProvider({
    auth: { swid: conn.swid, espnS2: conn.espn_s2 },
    season,
  });
  const leagues = await provider.listUserLeagues(season);
  return NextResponse.json({ leagues });
}
