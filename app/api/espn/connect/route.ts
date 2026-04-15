import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Validate a pair of ESPN cookies by hitting the `fan` profile endpoint.
// If the cookies are valid ESPN returns a payload with the user's id +
// display name. Bad cookies return 401/403 or a clearly empty payload.
async function validateCookies(swid: string, espnS2: string) {
  const url = `https://fan.api.espn.com/apis/v2/fans/${encodeURIComponent(swid)}?view=chui_default`;
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      Cookie: `SWID=${swid}; espn_s2=${espnS2}`,
    },
  });
  if (!res.ok) return null;
  const json = (await res.json()) as {
    id?: string;
    firstName?: string;
    lastName?: string;
    displayName?: string;
  };
  if (!json?.id) return null;
  const display =
    json.displayName ??
    [json.firstName, json.lastName].filter(Boolean).join(" ").trim();
  return { espn_user_id: json.id, display_name: display || null };
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  }

  const body = (await request.json()) as {
    swid?: string;
    espn_s2?: string;
  };
  const swidRaw = body.swid?.trim();
  const espnS2 = body.espn_s2?.trim();
  if (!swidRaw || !espnS2) {
    return NextResponse.json(
      { error: "Missing SWID or espn_s2" },
      { status: 400 },
    );
  }
  // ESPN's SWID is stored with braces in cookies. Accept either form.
  const swid = swidRaw.startsWith("{") ? swidRaw : `{${swidRaw.replace(/[{}]/g, "")}}`;

  const validated = await validateCookies(swid, espnS2);
  if (!validated) {
    return NextResponse.json(
      { error: "ESPN rejected those cookies. Double-check SWID and espn_s2." },
      { status: 401 },
    );
  }

  return NextResponse.json({
    swid,
    espn_s2: espnS2,
    espn_user_id: validated.espn_user_id,
    espn_display_name: validated.display_name,
  });
}
