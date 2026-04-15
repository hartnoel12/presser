import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/resend";
import { wrapEmail } from "@/lib/email-template";

const SAMPLE_HTML = `
<h1>Your morning briefing, ${new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}</h1>
<p>Welcome to <strong>The Presser</strong>. Here's what a real briefing looks like once your leagues and teams are wired up.</p>
<h2>Gridiron Gauntlet · Week 10 prep</h2>
<p>🚨 <strong>Injury concern:</strong> Your WR1 is officially <em>questionable</em> with a hamstring issue. Expected to play, but monitor inactives at 11:30am ET.</p>
<p>🌧️ <strong>Weather:</strong> Rain and 18mph gusts forecast for your flex's game in Cleveland. Historically, that kicker hits under 70% in these conditions.</p>
<p>✅ <strong>Matchup lean:</strong> Your opponent's TE draws the worst coverage matchup of the week. Your TE, meanwhile, faces the league's best. Consider a streamer.</p>
<p><strong>Action:</strong> Start your WR2 over the flex if your WR1 sits. Grab the backup RB on waivers.</p>
<h2>Patriots · Sunday vs. Bills</h2>
<p>Patriots are 4.5-point home dogs. Key development: <strong>Mac Jones back in practice full</strong> after missing Wednesday. Buffalo's secondary remains thin without Taron Johnson.</p>
<p><strong>Story to watch:</strong> Rhamondre Stevenson's touches. He's averaged 22 over the last three weeks — if that trends down early, it's a bad sign for the gameplan.</p>
<p style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #2A2A2A; color: #A39D94; font-size: 13px;">
This is a sample. Finish onboarding and you'll get your real briefing tomorrow morning at your chosen send time.
</p>
`;

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !user.email) {
    return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  }

  if (!process.env.RESEND_API_KEY) {
    return NextResponse.json(
      { error: "Email not configured" },
      { status: 500 },
    );
  }

  const subject = "Your sample Presser briefing";
  const html = wrapEmail({ subject, bodyHtml: SAMPLE_HTML });

  try {
    await sendEmail({ to: user.email, subject, html });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Send failed" },
      { status: 500 },
    );
  }
}
