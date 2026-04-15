import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import {
  getLeagueRosters,
  getCachedNFLPlayers,
  getNFLState,
  getWeeklyStats,
  type PlayerStatLine,
} from "@/lib/sleeper";
import { getNFLScoreboard } from "@/lib/espn";
import { teamsPlayingByWeekday, shouldBriefToday } from "@/lib/brief-schedule";
import {
  summarizePlayerForm,
  computeDefenseVsPosition,
  type DefenseVsPositionTable,
} from "@/lib/player-form";
import { NFL_STADIUMS, isWeatherNotable } from "@/lib/nfl-stadiums";
import { getGameWeather } from "@/lib/weather";
import {
  generatePersonalPulse,
  type PulseContext,
  type PulseRosterEntry,
} from "@/lib/anthropic";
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

function hydrateRoster(
  playerIds: string[] | null | undefined,
  players: Record<string, SleeperPlayer>,
  recentStatsByWeek: Array<Record<string, PlayerStatLine>>,
  seasonStatsByWeek: Array<Record<string, PlayerStatLine>>,
  dvp?: DefenseVsPositionTable,
  nextWeekOpponents?: Record<string, string>,
): PulseRosterEntry[] {
  if (!playerIds) return [];
  const out: PulseRosterEntry[] = [];
  for (const pid of playerIds) {
    const p = players[pid];
    if (!p) continue;
    const name = p.full_name ?? `${p.first_name} ${p.last_name}`;

    const recentLines = recentStatsByWeek
      .map((w) => w[pid])
      .filter((l): l is PlayerStatLine => !!l);
    const seasonLines = seasonStatsByWeek
      .map((w) => w[pid])
      .filter((l): l is PlayerStatLine => !!l);

    const entry: PulseRosterEntry = { name, team: p.team, position: p.position };

    if (recentLines.length > 0 || seasonLines.length > 0) {
      const form = summarizePlayerForm(recentLines, seasonLines, p.position);
      entry.recentForm = {
        lastN: {
          games: form.lastN.games,
          carries: form.lastN.carries,
          rushYds: form.lastN.rushYds,
          targets: form.lastN.targets,
          receptions: form.lastN.receptions,
          recYds: form.lastN.recYds,
          passAtt: form.lastN.passAtt,
          passYds: form.lastN.passYds,
          pointsPpr: form.lastN.pointsPpr,
        },
        season: {
          games: form.season.games,
          pointsPpr: form.season.pointsPpr,
        },
        trend: form.trend,
        note: form.note,
      };
    }

    if (dvp && nextWeekOpponents && p.team && p.position) {
      const opp = nextWeekOpponents[p.team];
      if (opp) {
        const row = dvp.lookup(opp, p.position);
        if (row) {
          entry.opponentDefenseRank = {
            opponent: opp,
            rank: row.rank,
            of: row.of,
            fantasyPointsAllowed: row.fantasyPointsAllowed,
          };
        }
      }
    }

    out.push(entry);
  }
  return out;
}

async function fetchSundayWeatherForTeam(
  team: string | null | undefined,
  nextWeekOpponents: Record<string, string> | undefined,
  nextWeekGameDates: Record<string, string> | undefined,
): Promise<PulseContext["sections"][number]["weather"] | null> {
  if (!team) return null;
  const stadium = NFL_STADIUMS[team];
  // Home-team-only fetch: if the team is AWAY next week, check their opponent's stadium.
  // Simplest: pick whichever team is home for this matchup.
  let homeTeam = team;
  if (nextWeekOpponents && nextWeekOpponents[team]) {
    // We don't track home/away explicitly in the simple opponentByTeam map.
    // If this team's stadium exists and is outdoor, use it. Otherwise try opponent's.
    homeTeam = NFL_STADIUMS[team]?.indoor
      ? nextWeekOpponents[team]
      : team;
  }
  const s = NFL_STADIUMS[homeTeam];
  if (!s || s.indoor) return null;
  const when = nextWeekGameDates?.[homeTeam] ?? nextWeekGameDates?.[team];
  if (!when) return null;
  try {
    const w = await getGameWeather(s.lat, s.lon, when);
    if (!w) return null;
    return {
      location: s.city,
      tempF: w.tempF,
      precipitation: w.precipitation,
      windMph: w.windMph,
      summary: w.summary,
      notable: isWeatherNotable({
        windMph: w.windMph,
        precipitation: w.precipitation,
      }),
    };
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const dryRun = url.searchParams.get("dry") === "1";
  const skipAI = url.searchParams.get("skip_ai") === "1";
  const targetUserId = url.searchParams.get("user_id");
  // `ignore_send_time=1` bypasses the "is this user's local send-time NOW"
  // filter so you can preview any user's pulse at any hour.
  const ignoreSendTime =
    url.searchParams.get("ignore_send_time") === "1" || dryRun;

  const dryPreviews: Array<{
    to: string;
    subject: string;
    html: string;
    text: string;
  }> = [];

  const supabase = createServiceRoleClient();
  const now = new Date();
  const currentUtcHour = now.getUTCHours();

  // Full-offseason guard. Preseason + postseason are still useful (camp
  // news, playoff matchups), but Feb-July is a dead period.
  const forceOffseason = url.searchParams.get("force") === "1";
  if (!forceOffseason) {
    try {
      const state = await getNFLState();
      if (state.season_type === "off") {
        await supabase.from("cron_errors").insert({
          source: "cron_personal_pulse",
          event_type: "offseason_skip",
          message: `season_type=off (week ${state.week})`,
        });
        return NextResponse.json({
          sent: 0,
          skipped: true,
          skipReason: "offseason",
          dryRun,
          dryPreviews,
        });
      }
    } catch {
      // If we can't read state, proceed — Sleeper being unreachable shouldn't
      // silently kill the whole cron.
    }
  }

  let prefsQ = supabase
    .from("notification_prefs")
    .select("user_id, send_time, timezone, personal_pulse_email_enabled");
  if (targetUserId) prefsQ = prefsQ.eq("user_id", targetUserId);
  const { data: prefs } = await prefsQ;
  if (!prefs) return NextResponse.json({ sent: 0, dryRun, dryPreviews });

  const due = prefs.filter((p) => {
    if (!p.personal_pulse_email_enabled && !dryRun) return false;
    if (ignoreSendTime) return true;
    try {
      return tzSendHourUtc(p.send_time, p.timezone, now) === currentUtcHour;
    } catch {
      return false;
    }
  });

  if (due.length === 0) return NextResponse.json({ sent: 0, dryRun, dryPreviews });

  const players = await getCachedNFLPlayers(supabase);
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  // ── Once-per-run: stats + schedule + defense-vs-position table ─────────
  // These fetches are identical for every user this tick, so we do them once.
  let recentStatsByWeek: Array<Record<string, PlayerStatLine>> = [];
  let seasonStatsByWeek: Array<Record<string, PlayerStatLine>> = [];
  let dvp: DefenseVsPositionTable | undefined;
  let nextWeekOpponents: Record<string, string> = {};
  let nextWeekGameDates: Record<string, string> = {};
  let currentWeekGames: Awaited<ReturnType<typeof getNFLScoreboard>> = [];
  try {
    const state = await getNFLState();
    const currentWeek = state.display_week ?? state.week ?? 1;
    const season = state.season;

    // Last N completed weeks (up to 4). If currentWeek=1 we have nothing yet.
    const N_RECENT = 4;
    const recentWeeks: number[] = [];
    for (let w = Math.max(1, currentWeek - N_RECENT); w < currentWeek; w++) {
      recentWeeks.push(w);
    }
    const seasonWeeks: number[] = [];
    for (let w = 1; w < currentWeek; w++) seasonWeeks.push(w);

    const seasonStatsResolved = await Promise.all(
      seasonWeeks.map((w) =>
        getWeeklyStats(season, w).catch(
          () => ({}) as Record<string, PlayerStatLine>,
        ),
      ),
    );
    seasonStatsByWeek = seasonStatsResolved;
    recentStatsByWeek = seasonStatsResolved.slice(-N_RECENT);

    // ESPN scoreboards for the SAME window — needed to know who each team
    // played (defense-vs-position join).
    const playedScoreboards = await Promise.all(
      seasonWeeks.map((w) => getNFLScoreboard(w).catch(() => [])),
    );
    const opponentsByWeek = playedScoreboards.map((games) => {
      const map: Record<string, string> = {};
      for (const g of games) {
        if (!g.home.abbr || !g.away.abbr) continue;
        map[g.home.abbr] = g.away.abbr;
        map[g.away.abbr] = g.home.abbr;
      }
      return map;
    });

    const playerPos: Record<
      string,
      { team: string | null; position: string | null }
    > = {};
    for (const [pid, p] of Object.entries(players)) {
      playerPos[pid] = { team: p.team, position: p.position };
    }

    dvp = computeDefenseVsPosition(
      seasonStatsByWeek.map((stats, i) => ({
        stats,
        opponentByTeam: opponentsByWeek[i] ?? {},
      })),
      playerPos,
    );

    // Current week's schedule for opponent + kickoff lookups + game-day filtering.
    currentWeekGames = await getNFLScoreboard(currentWeek).catch(() => []);
    for (const g of currentWeekGames) {
      if (g.home.abbr && g.away.abbr) {
        nextWeekOpponents[g.home.abbr] = g.away.abbr;
        nextWeekOpponents[g.away.abbr] = g.home.abbr;
        nextWeekGameDates[g.home.abbr] = g.kickoff;
        nextWeekGameDates[g.away.abbr] = g.kickoff;
      }
    }
  } catch (err) {
    console.error("pulse: stats/schedule prep failed", err);
  }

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

    // Game-day filter: fantasy leagues fire Thursday; real-team follows fire
    // the day that NFL team plays this week. If none of a user's coverage
    // items are "due today" in their tz, skip this user entirely.
    const teamsByDay = teamsPlayingByWeekday(currentWeekGames, p.timezone);
    const dueLeagues = dryRun
      ? leagues
      : leagues.filter((l) =>
          shouldBriefToday(l, now, p.timezone, teamsByDay),
        );
    if (dueLeagues.length === 0) continue;

    const { data: sleeperConn } = await supabase
      .from("sleeper_connections")
      .select("sleeper_user_id")
      .eq("user_id", p.user_id)
      .maybeSingle();

    const sections: PulseContext["sections"] = [];

    for (const l of dueLeagues) {
      if (l.type === "fantasy" && l.sleeper_league_id && sleeperConn) {
        let starterIds: string[] = [];
        let record = "";
        try {
          const rosters = await getLeagueRosters(l.sleeper_league_id);
          const mine = rosters.find(
            (r) => r.owner_id === sleeperConn.sleeper_user_id,
          );
          starterIds = mine?.starters ?? mine?.players ?? [];
          if (mine) {
            record = `${mine.settings.wins}-${mine.settings.losses}${mine.settings.ties ? `-${mine.settings.ties}` : ""}`;
          }
        } catch {
          starterIds = [];
        }

        const roster = hydrateRoster(
          starterIds,
          players,
          recentStatsByWeek,
          seasonStatsByWeek,
          dvp,
          nextWeekOpponents,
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
        // Top 10 rostered skill players on the followed NFL team (by last-N PPR).
        const teamIds = Object.entries(players)
          .filter(
            ([, p]) =>
              p.team === l.nfl_team &&
              ["QB", "RB", "WR", "TE", "K"].includes(p.position ?? ""),
          )
          .map(([id]) => id);

        const roster = hydrateRoster(
          teamIds,
          players,
          recentStatsByWeek,
          seasonStatsByWeek,
          dvp,
          nextWeekOpponents,
        )
          .sort(
            (a, b) =>
              (b.recentForm?.lastN.pointsPpr ?? 0) -
              (a.recentForm?.lastN.pointsPpr ?? 0),
          )
          .slice(0, 10);

        const { data: news } = await supabase
          .from("player_news")
          .select("player_name, headline, raw_text")
          .gte("published_at", since)
          .eq("team", l.nfl_team)
          .limit(20);

        const weather = await fetchSundayWeatherForTeam(
          l.nfl_team,
          nextWeekOpponents,
          nextWeekGameDates,
        );

        sections.push({
          kind: "real_team",
          title: l.league_name,
          teamName: l.nfl_team,
          roster,
          news:
            news?.map((n) => ({
              player: n.player_name,
              headline: n.headline,
              rawText: n.raw_text,
            })) ?? [],
          weather,
        });
      }
    }

    if (sections.length === 0) continue;

    try {
      if (skipAI) {
        dryPreviews.push({
          to: profile.email,
          subject: "(skip_ai) Personal Pulse context only",
          html: "",
          text: JSON.stringify({ sections }, null, 2),
        });
        continue;
      }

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

      if (dryRun) {
        dryPreviews.push({
          to: profile.email,
          subject: result.subject,
          html,
          text: result.text,
        });
        continue;
      }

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

  return NextResponse.json({ sent, dryRun, dryPreviews });
}

export async function GET(request: Request) {
  return POST(request);
}
