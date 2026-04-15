import type { UnsubscribeKind } from "@/types";

// Physical address is a CAN-SPAM requirement. Fill this in before going live.
export const SENDER_POSTAL_ADDRESS =
  process.env.SENDER_POSTAL_ADDRESS ||
  "The Presser · PO Box TBD · Brooklyn, NY 11201";

export function buildUnsubscribeUrl({
  token,
  kind,
  tokenType,
}: {
  token: string;
  kind: UnsubscribeKind;
  tokenType: "user" | "invite";
}) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const params = new URLSearchParams({ t: token, kind, type: tokenType });
  return `${appUrl}/unsubscribe?${params.toString()}`;
}

export function listUnsubscribeHeaders(unsubscribeUrl: string) {
  // RFC 8058 one-click. Gmail/Yahoo bulk senders require this from Feb 2024.
  return {
    "List-Unsubscribe": `<${unsubscribeUrl}&oneClick=1>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

export function validKind(k: string | null | undefined): UnsubscribeKind {
  if (k === "personal_pulse" || k === "league_letter") return k;
  return "all";
}
