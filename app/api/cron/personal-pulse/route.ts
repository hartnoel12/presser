import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import {
  getLeagueRosters,
  getCachedNFLPlayers,
} from "@/lib/sleeper";
import { generatePersonalPulse, type PulseContext } from "@/lib/anthropic";
import { sendEmail } from "@/lib/resend";
import { wrapEmail } from "@/lib/email-template";
import {
  buildUnsubscribeUrl,
  listUnsubscribeHeaders,
} from "@/lib/unsubscribe";
import type { League, Profile, SleeperPlayer } from "@/types";

export const runtime = "nodejs";
export const maxDuration = 300;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

// Convert "HH:mm" in tz → UTC hour for a given date.
function tzSendHourUtc(timeStr: string, timezone: string, now: Date): number {
  const [hh, mm] = timeStr.split(":").map(Number);
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(now).map((p) => [p.type, p.value]),
  );
  const localIso = `${parts.year}-${parts.month}-${parts.day}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00`;
  // figure out tz offset by constructing a date as if localIso were UTC then diffing
  const asUtc = new Date(localIso + "Z").getTime();
  const fromLocalString = new Date(
    new Date(now.toLocaleString("en-US", { timeZone: "UTC" })).getTime() -
      new Date(now.toLocaleString("en-US", { timeZone: timezone })).getTime() +
      asUtc,
  );
  return fromLocalString.getUTCHours();
}

async function buildRoster(
  leagueId: string,
  userSleeperId: string,
  players: Record<string, SleeperPlayer>,
) {
  try {
    const rosters = await getLeagueRosters(leagueId);
    const mine = rosters.find((r) => r.owner_id === userSleeperId);
    if (!mine?.players) return { roster: [], record: "" };
    return {
      roster: mine.players
        .map((pid) => players[pid])
        .filter(Boolean)
        .map((p) => ({
          name: p.full_name ?? `${p.first_name} ${p.last_name}`,
          team: p.team,
          position: p.position,
        })),
      record: `${mine.settings.wins}-${mine.settings.losses}${mine.settings.ties ? `-${mine.settings.ties}` : ""}`,
    };
  } catch {
    return { roster: [], record: "" };
  }
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createServiceRoleClient();
  const now = new Date();
  const currentUtcHour = now.getUTCHours();

  const { data: prefs } = await supabase
    .from("notification_prefs")
    .select(
      "user_id, send_time, timezone, personal_pulse_email_enabled",
    );
  if (!prefs) return NextResponse.json({ sent: 0 });

  const due = prefs.filter((p) => {
    if (!p.personal_pulse_email_enabled) return false;
    try {
      return tzSendHourUtc(p.send_time, p.timezone, now) === currentUtcHour;
    } catch {
      return false;
    }
  });

  if (due.length === 0) return NextResponse.json({ sent: 0 });

  const players = await getCachedNFLPlayers(supabase);
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  let sent = 0;

  for (const p of due) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", p.user_id)
      .single<Profile>();
    if (!profile?.email) continue;

    const { data: leagues } = await supabase
      .from("leagues")
      .select("*")
      .eq("user_id", p.user_id)
      .eq("personal_pulse_enabled", true)
      .eq("is_active", true)
      .returns<League[]>();
    if (!leagues || leagues.length === 0) continue;

    const { data: sleeperConn } = await supabase
      .from("sleeper_connections")
      .select("sleeper_user_id")
      .eq("user_id", p.user_id)
      .maybeSingle();

    const sections: PulseContext["sections"] = [];

    for (const l of leagues) {
      if (l.type === "fantasy" && l.sleeper_league_id && sleeperConn) {
        const { roster, record } = await buildRoster(
          l.sleeper_league_id,
          sleeperConn.sleeper_user_id,
          players,
        );
        const names = roster.map((r) => r.name);
        const { data: news } = await supabase
          .from("player_news")
          .select("player_name, headline, raw_text")
          .gte("published_at", since)
          .in("player_name", names.length ? names : [""])
          .limit(20);
        sections.push({
          kind: "fantasy",
          title: l.league_name,
          record,
          roster,
          news:
            news?.map((n) => ({
              player: n.player_name,
              headline: n.headline,
              rawText: n.raw_text,
            })) ?? [],
        });
      } else if (l.type === "real_team" && l.nfl_team) {
        const { data: news } = await supabase
          .from("player_news")
          .select("player_name, headline, raw_text")
          .gte("published_at", since)
          .eq("team", l.nfl_team)
          .limit(20);
        sections.push({
          kind: "real_team",
          title: l.league_name,
          teamName: l.nfl_team,
          news:
            news?.map((n) => ({
              player: n.player_name,
              headline: n.headline,
              rawText: n.raw_text,
            })) ?? [],
        });
      }
    }

    if (sections.length === 0) continue;

    try {
      const result = await generatePersonalPulse({
        userName: profile.email.split("@")[0],
        sections,
      });
      const unsubscribeUrl = buildUnsubscribeUrl({
        token: profile.unsubscribe_token,
        kind: "personal_pulse",
        tokenType: "user",
      });
      const html = wrapEmail({
        subject: result.subject,
        bodyHtml: result.html,
        unsubscribeUrl,
      });
      await sendEmail({
        to: profile.email,
        subject: result.subject,
        html,
        text: result.text,
        headers: listUnsubscribeHeaders(unsubscribeUrl),
      });
      await supabase.from("newsletters").insert({
        user_id: p.user_id,
        type: "personal_pulse",
        subject: result.subject,
        content_html: result.html,
        content_text: result.text,
        sent_at: new Date().toISOString(),
      });
      sent += 1;
    } catch (err) {
      console.error("pulse error for", p.user_id, err);
    }
  }

  return NextResponse.json({ sent });
}

export async function GET(request: Request) {
  return POST(request);
}
