import { NextResponse } from "next/server";
import { handleUnsubscribe } from "@/lib/unsubscribeHandler";
import { validKind } from "@/lib/unsubscribe";

// RFC 8058 one-click POST (triggered by mail clients like Gmail).
export async function POST(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("t") ?? "";
  const kind = validKind(url.searchParams.get("kind"));
  const tokenType =
    url.searchParams.get("type") === "invite" ? "invite" : "user";

  const result = await handleUnsubscribe({ token, kind, tokenType });
  if (!result.ok) {
    return NextResponse.json({ error: result.reason }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
