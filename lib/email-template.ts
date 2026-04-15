import { SENDER_POSTAL_ADDRESS } from "./unsubscribe";

const BG = "#0D0D0D";
const FG = "#F5F0E8";
const CARD = "#141414";
const ACCENT = "#D4A843";
const BORDER = "#2A2A2A";
const MUTED = "#A39D94";

export function wrapEmail({
  subject,
  bodyHtml,
  unsubscribeUrl,
  shareUrl,
  preamble,
}: {
  subject: string;
  bodyHtml: string;
  unsubscribeUrl?: string;
  shareUrl?: string;
  preamble?: string;
}) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(subject)}</title>
<style>
  body { margin:0; padding:0; background:${BG}; color:${FG}; font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; }
  .wrap { max-width: 640px; margin: 0 auto; padding: 24px 20px; }
  .masthead { font-family: 'Playfair Display', Georgia, serif; color:${FG}; font-weight:700; letter-spacing: 0.35em; font-size: 20px; text-align:center; }
  .rule { height: 1px; background: ${ACCENT}; margin: 10px auto 28px; max-width: 120px; }
  .card { background:${CARD}; border:1px solid ${BORDER}; padding: 28px 24px; }
  .preamble { font-size: 13px; color: ${MUTED}; margin-bottom: 14px; font-style: italic; }
  h1 { font-family: 'Playfair Display', Georgia, serif; font-size: 24px; margin: 0 0 4px; color:${FG}; }
  h2 { font-family: 'Playfair Display', Georgia, serif; font-size: 18px; margin: 24px 0 8px; color:${FG}; border-bottom:1px solid ${BORDER}; padding-bottom: 4px; }
  h3 { font-family: 'Playfair Display', Georgia, serif; font-size: 15px; margin: 18px 0 6px; color:${FG}; }
  p { font-size: 15px; line-height: 1.6; color:${FG}; margin: 0 0 12px; }
  strong { color: ${ACCENT}; font-weight: 600; }
  ul { padding-left: 20px; margin: 0 0 12px; }
  li { font-size: 15px; line-height: 1.6; color:${FG}; margin-bottom: 6px; }
  a { color: ${ACCENT}; }
  .share { margin-top: 20px; padding-top: 16px; border-top: 1px dashed ${BORDER}; text-align: center; }
  .share a { display: inline-block; padding: 8px 14px; border: 1px solid ${ACCENT}; color: ${ACCENT}; text-decoration: none; font-size: 13px; letter-spacing: 0.1em; text-transform: uppercase; }
  .footer { text-align:center; color:${MUTED}; font-size: 11px; letter-spacing: 0.08em; margin-top: 28px; padding-top: 16px; border-top:1px solid ${BORDER}; line-height: 1.6; }
  .footer a { color:${MUTED}; text-decoration: underline; }
</style>
</head>
<body>
<div class="wrap">
  <div class="masthead">THE PRESSER</div>
  <div class="rule"></div>
  <div class="card">
    ${preamble ? `<div class="preamble">${escapeHtml(preamble)}</div>` : ""}
    ${bodyHtml}
    ${
      shareUrl
        ? `<div class="share"><a href="${shareUrl}">Share this briefing →</a></div>`
        : ""
    }
  </div>
  <div class="footer">
    The Presser · Your teams. Your players. One briefing.<br/>
    ${escapeHtml(SENDER_POSTAL_ADDRESS)}<br/>
    ${
      unsubscribeUrl
        ? `<a href="${unsubscribeUrl}">Unsubscribe</a> · <a href="${unsubscribeUrl}&kind=all">Unsubscribe from all</a>`
        : ""
    }
  </div>
</div>
</body>
</html>`;
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
