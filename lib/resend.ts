import { Resend } from "resend";

let _client: Resend | null = null;
function client() {
  if (!_client) _client = new Resend(process.env.RESEND_API_KEY!);
  return _client;
}

const FROM = process.env.RESEND_FROM_EMAIL || "The Presser <briefings@thepresser.app>";

export async function sendEmail({
  to,
  subject,
  html,
  text,
  headers,
}: {
  to: string;
  subject: string;
  html: string;
  text?: string;
  headers?: Record<string, string>;
}) {
  return client().emails.send({
    from: FROM,
    to,
    subject,
    html,
    text,
    headers,
  });
}
