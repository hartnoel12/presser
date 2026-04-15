import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/resend";
import { wrapEmail } from "@/lib/email-template";

const SAMPLE_HTML = `
<h1>Your morning briefing, ${new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}</h1>
<p>Welcome to <strong>The Presser</strong>. Here's what a real briefing looks like once your leagues and teams are wired up.</p>
<h2>Gridiron Gauntlet · Week 10 prep</h2>
<p>🚨 <strong>Injury concern:</strong> Your WR1 popped up <em>limited</em> on Wednesday with an ankle. Expected to play, but monitor inactives at 11:30am ET.</p>
<p>🌧️ <strong>Weather:</strong> Rain and 17mph gusts forecast for your flex's game in Chicago. Your QB's completion rate in 15+mph gusts this season: 54% vs. his 64% baseline.</p>
<p>✅ <strong>Matchup lean:</strong> Your TE draws Washington — 30th in fantasy points allowed to the position. Your opponent's TE faces Baltimore — 3rd. Net: you're up.</p>
<p><strong>Action:</strong> Start your WR2 over the flex if your WR1 sits. The waiver kicker you've been streaming can go — Brandon Aubrey is available.</p>
<h2>Patriots · Sunday vs. Bills</h2>
<p>Patriots are 4.5-point home dogs. Drake Maye was <strong>full-go Wednesday</strong> after the shoulder scare. Buffalo's secondary remains thin without Taron Johnson.</p>
<p><strong>Story to watch:</strong> Rhamondre Stevenson's touches. He's averaged 19 over the last three weeks — if McDaniels pivots to the pass early, that's a bad sign for the gameplan.</p>
<p style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #2A2A2A; color: #A39D94; font-size: 13px;">
This is a sample. Finish onboarding and you'll get your real briefing tomorrow morning at your chosen send time — grounded in your actual roster, recent stats, and real-time news.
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
