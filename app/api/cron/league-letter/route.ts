import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import {
  getNFLState,
  getCachedNFLPlayers,
  getWeeklyStats,
} from "@/lib/sleeper";
import { getProviderForLeague } from "@/lib/fantasy";
import type {
  H2HMeeting,
  PastSeasonSummary,
  PastLetter,
  NextWeekMatchupCtx,
} from "@/lib/anthropic";
import {
  buildTeamSnapshots,
  buildWeekNarrative,
  computeStreaks,
  computeRivalries,
  summarizeTransactions,
  detectInjuries,
  tallyInjuryToll,
} from "@/lib/league-analytics";
import {
  getNFLScoreboard,
  pickWatchlistGames,
  rosteredTeamCounts,
} from "@/lib/espn";
import { computePlayoffOdds } from "@/lib/playoff-odds";
import { decideLetterMode, detectLeagueFormat, deriveValueFormat } from "@/lib/letter-mode";
import { getFantasyCalcValues, buildValueLookup } from "@/lib/fantasycalc";
import { generateLeagueLetter, type LeagueLetterContext } from "@/lib/anthropic";
import { sendEmail } from "@/lib/resend";
import { wrapEmail } from "@/lib/email-template";
import {
  buildUnsubscribeUrl,
  listUnsubscribeHeaders,
} from "@/lib/unsubscribe";
import type { League } from "@/types";

export const runtime = "nodejs";
export const maxDuration = 300;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

async function currentNFLWeek(): Promise<number> {
  try {
    const state = await getNFLState();
    const w = state.display_week ?? state.week ?? state.leg ?? 1;
    // League letter runs Thursday morning AFTER last week's games.
    return Math.max(1, w - 1);
  } catch {
    const today = new Date();
    const seasonStart = new Date(Date.UTC(today.getUTCFullYear(), 8, 5));
    return Math.max(
      1,
      Math.min(
        Math.floor(
          (today.getTime() - seasonStart.getTime()) /
            (7 * 24 * 60 * 60 * 1000),
        ) + 1,
        18,
      ),
    );
  }
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const dryRun = url.searchParams.get("dry") === "1";
  // Dry-runs implicitly bypass the offseason guard — the whole point of a
  // dry-run is to preview output, so an offseason "nothing due" result is
  // never what you want. Explicit `?force=1` still works for live re-runs.
  const forceOffseason =
    dryRun || url.searchParams.get("force") === "1";
  const skipAI = url.searchParams.get("skip_ai") === "1";
  const targetLeagueId = url.searchParams.get("league_id");

  const dryPreviews: Array<{
    league: string;
    subject?: string;
    contextOnly?: boolean;
    recipients: { users: string[]; invites: string[] };
    html?: string;
    text?: string;
    contextPreview?: unknown;
  }> = [];

  const supabase = createServiceRoleClient();

  // ── Offseason guard ────────────────────────────────────────────────────
  // Allow `regular` and `post` NFL weeks (we need `post` because some leagues
  // finish their championship on NFL Week 18 and the final recap goes out
  // Thursday of NFL Week 19 when the league is in "post" season_type).
  // `?force=1` bypasses the guard (useful for manual testing).
  let nflWeek = 0;
  let nflSeasonType = "regular";
  if (!forceOffseason) {
    let skipReason: string | null = null;
    try {
      const state = await getNFLState();
      nflWeek = state.display_week ?? state.week ?? state.leg ?? 0;
      nflSeasonType = state.season_type;
      if (state.season_type !== "regular" && state.season_type !== "post") {
        skipReason = `season_type=${state.season_type} (pre/off)`;
      }
    } catch (err) {
      skipReason = `NFL state fetch failed: ${err instanceof Error ? err.message : "unknown"}`;
    }
    if (skipReason) {
      await supabase.from("cron_errors").insert({
        source: "cron_league_letter",
        event_type: "offseason_skip",
        message: skipReason,
      });
      return NextResponse.json({ sent: 0, skipped: true, skipReason });
    }
  } else {
    // Dry-run or force=1 bypasses the guard. Default to whatever the calendar
    // actually says so a mid-April dry-run produces a PREVIEW letter (Week 1,
    // regular), not a fake "Week 1 recap" of games that haven't been played.
    const explicitWeek = url.searchParams.get("nfl_week");
    const explicitType = url.searchParams.get("nfl_season_type");
    if (explicitWeek) {
      nflWeek = Number(explicitWeek);
      nflSeasonType = explicitType ?? "regular";
    } else {
      try {
        const state = await getNFLState();
        if (state.season_type === "regular" || state.season_type === "post") {
          nflWeek = state.display_week ?? state.week ?? state.leg ?? 1;
          nflSeasonType = state.season_type;
        } else {
          // preseason / offseason / unknown → season preview.
          nflWeek = 1;
          nflSeasonType = "regular";
        }
      } catch {
        nflWeek = 1;
        nflSeasonType = "regular";
      }
    }
  }

  let q = supabase
    .from("leagues")
    .select("*")
    .eq("league_letter_enabled", true)
    .eq("type", "fantasy")
    .eq("is_active", true);
  if (targetLeagueId) q = q.eq("id", targetLeagueId);
  const { data: leagues } = await q.returns<League[]>();

  if (!leagues || leagues.length === 0) {
    return NextResponse.json({ sent: 0, dryRun, dryPreviews });
  }

  const week = await currentNFLWeek();
  const players = await getCachedNFLPlayers(supabase);
  let sent = 0;

  for (const l of leagues) {
    const providerLeagueId = l.provider_league_id ?? l.sleeper_league_id;
    if (!providerLeagueId) continue;
    try {
      const provider = await getProviderForLeague(l, supabase);
      if (!provider) continue;
      const leagueMeta = await provider.getLeague(providerLeagueId);
      const mode = decideLetterMode(nflWeek, nflSeasonType, leagueMeta);
      if (mode === "skip") {
        await supabase.from("cron_errors").insert({
          source: "cron_league_letter",
          event_type: "league_skip",
          message: `${l.league_name}: no letter for NFL week ${nflWeek} (${nflSeasonType})`,
        });
        continue;
      }

      // Preview mode has no current-week matchups (games not played yet).
      // In that case we recap week = 0 and skip transactions.
      const recapWeek =
        mode === "preview" ? 0 : mode === "final_recap" ? week : week;
      const fetchMatchups = mode === "preview";

      const [rosters, users, matchups, txns] = await Promise.all([
        provider.getLeagueRosters(providerLeagueId),
        provider.getLeagueUsers(providerLeagueId),
        fetchMatchups
          ? Promise.resolve([])
          : provider.getMatchups(providerLeagueId, recapWeek).catch(() => []),
        fetchMatchups
          ? Promise.resolve([])
          : provider.getTransactions(providerLeagueId, recapWeek).catch(() => []),
      ]);
      const meta = leagueMeta;
      // ESPN provider embeds player metadata in roster responses — merge it
      // into the shared player lookup so downstream analytics can resolve
      // espn:<id> keys.
      if (provider.getProviderPlayers) {
        const extra = await provider.getProviderPlayers();
        Object.assign(players, extra);
      }

      const snapshots = buildTeamSnapshots(rosters, users);
      const teamById = new Map(snapshots.map((s) => [s.rosterId, s]));
      const weekNarrative =
        mode === "preview"
          ? {
              weekNumber: 0,
              matchups: [],
              byeRosterIds: [],
              highScorer: null,
              lowScorer: null,
              blowout: null,
              nailbiter: null,
              highScoringLoser: null,
              benchRegrets: [],
            }
          : buildWeekNarrative(recapWeek, matchups, teamById, players);

      const leagueFormat = detectLeagueFormat(meta);

      // Fetch the last 3 weeks of Sleeper stats so we can value trades by
      // recent PPR (used for redraft). Cheap: cached in-process, skipped for
      // preview (recapWeek=0).
      const tradeValueWeeks: Array<Record<string, { pts_ppr?: number }>> = [];
      if (mode !== "preview" && recapWeek > 0) {
        for (let w = Math.max(1, recapWeek - 2); w <= recapWeek; w++) {
          try {
            tradeValueWeeks.push(
              (await getWeeklyStats(meta.season, w)) as Record<
                string,
                { pts_ppr?: number }
              >,
            );
          } catch {
            // skip; valueTrade tolerates missing weeks
          }
        }
      }

      // Pull FantasyCalc market values for every league format. For dynasty
      // and keeper the values are forward-looking market scores; for redraft
      // FantasyCalc has a dedicated redraft mode (isDynasty=false) that's
      // still a better trade-valuation signal than raw recent PPR.
      // Full league-shape snapshot — drives FantasyCalc params AND surfaces
      // to the prompt so Claude can reason about superflex / TEP / PPR.
      const vf = deriveValueFormat(meta);

      let marketValuesByPlayer: Record<string, number> | undefined;
      try {
        const fc = await getFantasyCalcValues({
          isDynasty: vf.isDynasty,
          numQbs: vf.numQbs,
          numTeams: vf.numTeams,
          ppr: vf.ppr,
        });
        marketValuesByPlayer = buildValueLookup(fc, players);
      } catch (err) {
        console.error("FantasyCalc fetch failed for", l.id, err);
      }

      const txSummary = summarizeTransactions(
        txns,
        rosters,
        users,
        players,
        tradeValueWeeks,
        marketValuesByPlayer,
      );

      // Pull last 7 days of player news to attach context to injury flags.
      const sevenDaysAgo = new Date(
        Date.now() - 7 * 24 * 60 * 60 * 1000,
      ).toISOString();
      const { data: recentNews } = await supabase
        .from("player_news")
        .select("player_name, headline")
        .gte("published_at", sevenDaysAgo);
      const newsByPlayer: Record<string, string> = {};
      for (const n of recentNews ?? []) {
        const key = (n.player_name as string).toLowerCase();
        if (!newsByPlayer[key]) newsByPlayer[key] = n.headline as string;
      }

      const injuries = detectInjuries(rosters, users, players, newsByPlayer);

      // Approximate season injury toll from THIS week's starters across all
      // matchups (Sleeper doesn't keep historical injury status, so we use
      // currently-injured-and-still-rostered as a proxy summed per starter slot).
      const weekStarters = matchups.map((m) => ({
        rosterOwner:
          rosters.find((r) => r.roster_id === m.roster_id)?.owner_id ?? "",
        starterIds: m.starters ?? [],
      }));
      const injuryToll = tallyInjuryToll(weekStarters, users, players);

      // Compute playoff odds. Assume a 14-week regular season (Sleeper default)
      // and top-6 with top-2 byes — common league shape. League settings could
      // override this in a future iteration.
      const REGULAR_SEASON_WEEKS = 14;
      const PLAYOFF_SLOTS = 6;
      const BYE_SLOTS = 2;
      const weeksRemaining = Math.max(0, REGULAR_SEASON_WEEKS - week);

      // In preview mode, seed & bias the simulator with roster strength so
      // playoff odds line up with power rankings (both driven by roster
      // value + past-season). Without this, preseason odds seed teams in
      // arbitrary Sleeper roster order and contradict the narrative.
      const preseasonStrength: Record<string, number> | undefined =
        mode === "preview"
          ? Object.fromEntries(
              snapshots.map((s) => {
                const rosterRow = rosters.find(
                  (r) => r.owner_id === s.ownerId,
                );
                const total = (rosterRow?.players ?? [])
                  .map((pid) => marketValuesByPlayer?.[pid] ?? 0)
                  .sort((a, b) => b - a)
                  .slice(0, 10)
                  .reduce((sum, v) => sum + v, 0);
                return [s.manager, total];
              }),
            )
          : undefined;

      const oddsRaw = computePlayoffOdds({
        snapshots,
        weeksRemaining,
        playoffSlots: PLAYOFF_SLOTS,
        byeSlots: BYE_SLOTS,
        iterations: 600,
        preseasonStrength,
      });

      // ESPN watchlist for next week.
      let nflWatch: Array<{
        home: string;
        away: string;
        kickoff: string;
        spread?: string;
      }> = [];
      try {
        const games = await getNFLScoreboard(week + 1);
        const counts = rosteredTeamCounts(rosters, players);
        nflWatch = pickWatchlistGames(games, counts, 3).map((g) => ({
          home: g.home.abbr,
          away: g.away.abbr,
          kickoff: g.kickoff,
          spread: g.spread,
        }));
      } catch {
        nflWatch = [];
      }

      // Store this week's narrative as the rich JSON blob (not just pairs).
      await supabase.from("league_history").upsert(
        {
          league_id: l.id,
          week,
          season: meta.season,
          matchup_data: weekNarrative,
          standings: snapshots,
        },
        { onConflict: "league_id,week,season" },
      );

      // Backfill any missing prior weeks of the current season so H2H + lore
      // works even if a commissioner just enabled the League Letter mid-year.
      for (let w = 1; w < week; w++) {
        const { data: exists } = await supabase
          .from("league_history")
          .select("id")
          .eq("league_id", l.id)
          .eq("week", w)
          .eq("season", meta.season)
          .maybeSingle();
        if (exists) continue;
        try {
          const mw = await provider.getMatchups(providerLeagueId, w);
          if (!mw.length) continue;
          const narr = buildWeekNarrative(w, mw, teamById, players);
          await supabase.from("league_history").upsert(
            {
              league_id: l.id,
              week: w,
              season: meta.season,
              matchup_data: narr,
              standings: snapshots,
            },
            { onConflict: "league_id,week,season" },
          );
        } catch {
          // skip weeks Sleeper doesn't return
        }
      }

      // Walk previous_league_id chain to backfill prior seasons.
      // Sleeper provides a real multi-year chain; ESPN returns just the
      // current season, so ESPN leagues cleanly short-circuit to [] here.
      const pastSeasons: PastSeasonSummary[] = [];
      const chain = await provider.getLeagueChain(providerLeagueId, 6);
      for (const prior of chain.slice(1)) {
        try {
          const [pRosters, pUsers] = await Promise.all([
            provider.getLeagueRosters(prior.league_id),
            provider.getLeagueUsers(prior.league_id),
          ]);
          const pSnapshots = buildTeamSnapshots(pRosters, pUsers);
          const pTeamById = new Map(pSnapshots.map((s) => [s.rosterId, s]));

          for (let w = 1; w <= 18; w++) {
            const { data: exists } = await supabase
              .from("league_history")
              .select("id")
              .eq("league_id", l.id)
              .eq("week", w)
              .eq("season", prior.season)
              .maybeSingle();
            if (exists) continue;
            try {
              const mw = await provider.getMatchups(prior.league_id, w);
              if (!mw.length) break;
              const narr = buildWeekNarrative(w, mw, pTeamById, players);
              if (narr.matchups.length === 0) break;
              await supabase.from("league_history").upsert(
                {
                  league_id: l.id,
                  week: w,
                  season: prior.season,
                  matchup_data: narr,
                  standings: pSnapshots,
                },
                { onConflict: "league_id,week,season" },
              );
            } catch {
              break;
            }
          }

          pastSeasons.push({
            season: prior.season,
            standings: pSnapshots
              .sort((a, b) => b.wins - a.wins || b.pointsFor - a.pointsFor)
              .map((s) => ({
                manager: s.manager,
                wins: s.wins,
                losses: s.losses,
                pointsFor: s.pointsFor,
              })),
          });
        } catch {
          // skip unreachable prior seasons
        }
      }

      // Pull all historical rows for streaks / rivalries / H2H index.
      const { data: history } = await supabase
        .from("league_history")
        .select("week, season, matchup_data")
        .eq("league_id", l.id)
        .order("recorded_at", { ascending: true });

      const weekHistoryForAnalytics = (history ?? []).map((h) => {
        const md = (h.matchup_data ?? {}) as {
          matchups?: typeof weekNarrative.matchups;
        };
        // Support both the legacy "bare matchups array" shape and the new
        // full-narrative shape.
        const matchupsArr = Array.isArray(h.matchup_data)
          ? (h.matchup_data as typeof weekNarrative.matchups)
          : (md.matchups ?? []);
        return {
          week: h.week as number,
          matchups: matchupsArr,
        };
      });

      const streaks = computeStreaks(snapshots, weekHistoryForAnalytics);
      const rivalries = computeRivalries(snapshots, weekHistoryForAnalytics);

      // H2H index keyed by sorted manager-name pair, across all seasons.
      const h2hIndex = new Map<string, H2HMeeting[]>();
      for (const h of history ?? []) {
        const md = h.matchup_data as {
          matchups?: typeof weekNarrative.matchups;
          benchRegrets?: typeof weekNarrative.benchRegrets;
        };
        const ms = Array.isArray(h.matchup_data)
          ? (h.matchup_data as typeof weekNarrative.matchups)
          : (md.matchups ?? []);
        const benchByMgr = new Map<string, number>();
        for (const br of md.benchRegrets ?? []) {
          benchByMgr.set(br.manager, br.benchedPoints);
        }
        for (const m of ms) {
          const [a, b] = [m.home.manager, m.away.manager].sort();
          const key = `${a}|${b}`;
          if (!h2hIndex.has(key)) h2hIndex.set(key, []);
          const winner = m.winner === "home" ? m.home : m.away;
          const loser = m.winner === "home" ? m.away : m.home;
          const loserBenched = benchByMgr.get(loser.manager);
          h2hIndex.get(key)!.push({
            season: h.season as string,
            week: h.week as number,
            winner: winner.manager,
            loser: loser.manager,
            winnerPoints: winner.points,
            loserPoints: loser.points,
            margin: m.margin,
            loserBenchRegret: loserBenched
              ? { benchedPoints: loserBenched }
              : null,
          });
        }
      }

      // Next week's matchups + H2H lookup per pairing.
      let nextWeekCtx: NextWeekMatchupCtx[] = [];
      try {
        const nextMatchups = await provider.getMatchups(providerLeagueId, week + 1);
        const groups = new Map<number, typeof nextMatchups>();
        for (const m of nextMatchups) {
          if (!groups.has(m.matchup_id)) groups.set(m.matchup_id, []);
          groups.get(m.matchup_id)!.push(m);
        }
        const pairs = [...groups.values()].filter((pair) => pair.length === 2);
        const built: NextWeekMatchupCtx[] = [];
        for (const [a, b] of pairs) {
          const aT = teamById.get(a.roster_id);
          const bT = teamById.get(b.roster_id);
          if (!aT || !bT) continue;
          const [mA, mB] = [aT.manager, bT.manager].sort();
          const h2h = h2hIndex.get(`${mA}|${mB}`) ?? [];
          const sortedH2H = [...h2h].sort((x, y) =>
            x.season === y.season
              ? x.week - y.week
              : x.season.localeCompare(y.season),
          );
          built.push({
            a: { manager: aT.manager, wins: aT.wins, losses: aT.losses },
            b: { manager: bT.manager, wins: bT.wins, losses: bT.losses },
            h2h: sortedH2H,
            recentLastMeeting: sortedH2H[sortedH2H.length - 1],
          });
        }
        nextWeekCtx = built;
      } catch {
        nextWeekCtx = [];
      }

      // Past League Letters (last 6) for narrative continuity.
      const { data: pastLettersRaw } = await supabase
        .from("newsletters")
        .select("week_number, subject, content_text, created_at")
        .eq("league_id", l.id)
        .eq("type", "league_letter")
        .order("created_at", { ascending: false })
        .limit(6);
      const pastLetters: PastLetter[] = (pastLettersRaw ?? []).map((n) => ({
        week: (n.week_number as number) ?? 0,
        season: meta.season,
        subject: n.subject as string,
        text: (n.content_text as string) ?? "",
      }));

      const ctx: LeagueLetterContext = {
        leagueName: l.league_name,
        season: meta.season,
        weekNumber: mode === "preview" ? 1 : recapWeek,
        mode,
        format: leagueFormat,
        formatDetail: vf,
        tone: (l.league_letter_tone ?? "funny_savage") as LeagueLetterContext["tone"],
        nicknames: (l.manager_nicknames ?? {}) as Record<string, string>,
        nextWeek: nextWeekCtx,
        pastSeasons,
        pastLetters,
        teams: snapshots.map((s) => ({
          manager: s.manager,
          teamName: s.teamName,
          wins: s.wins,
          losses: s.losses,
          ties: s.ties,
          pointsFor: s.pointsFor,
          pointsAgainst: s.pointsAgainst,
          pointsPerGame: s.pointsPerGame,
          luck: s.luck,
        })),
        rosters: rosters.map((r) => {
          const ownerId = r.owner_id;
          const manager =
            snapshots.find((s) => s.ownerId === ownerId)?.manager ?? "?";
          const SKILL = new Set(["QB", "RB", "WR", "TE"]);
          const entries = (r.players ?? [])
            .map((pid) => {
              const p = players[pid];
              if (!p || !SKILL.has(p.position ?? "")) return null;
              // Score: market value first (dynasty/keeper), else recent PPR.
              const marketValue = marketValuesByPlayer?.[pid];
              const recentPpr = tradeValueWeeks.reduce(
                (acc, w) => acc + (w[pid]?.pts_ppr ?? 0),
                0,
              );
              const sortKey =
                typeof marketValue === "number" ? marketValue : recentPpr;
              return {
                pid,
                name: p.full_name ?? `${p.first_name} ${p.last_name}`,
                position: p.position,
                team: p.team,
                value: marketValue,
                _sortKey: sortKey,
              };
            })
            .filter(
              (x): x is NonNullable<typeof x> => x !== null,
            )
            .sort((a, b) => b._sortKey - a._sortKey)
            .slice(0, 12)
            .map(({ name, position, team, value }) => ({
              name,
              position,
              team,
              ...(typeof value === "number" ? { value } : {}),
            }));
          return { manager, players: entries };
        }),
        week: {
          matchups: weekNarrative.matchups,
          byes: weekNarrative.byeRosterIds
            .map((rid) => teamById.get(rid)?.manager)
            .filter((m): m is string => !!m),
          highScorer: weekNarrative.highScorer,
          lowScorer: weekNarrative.lowScorer,
          blowout: weekNarrative.blowout,
          nailbiter: weekNarrative.nailbiter,
          highScoringLoser: weekNarrative.highScoringLoser,
          benchRegrets: weekNarrative.benchRegrets.map((b) => ({
            manager: b.manager,
            benchedPoints: b.benchedPoints,
          })),
        },
        streaks,
        rivalries,
        transactions: {
          waivers: txSummary.waivers.slice(0, 8),
          drops: txSummary.drops.slice(0, 6),
          trades: txSummary.trades,
          topFaabSpend: txSummary.topFaabSpend,
        },
        nflWatch,
        weeksRemaining,
        playoffOdds: oddsRaw.map((o) => ({
          manager: o.manager,
          seed: o.currentSeed,
          playoffPct: o.playoffPct,
          byePct: o.byePct,
        })),
        injuries,
        injuryToll,
      };

      if (skipAI) {
        dryPreviews.push({
          league: l.league_name,
          contextOnly: true,
          recipients: { users: [], invites: [] },
          contextPreview: ctx,
        });
        continue;
      }

      const result = await generateLeagueLetter(ctx);

      // Send to the league owner + any other Presser users in the same
      // league. Each provider indexes owners differently, so dispatch on
      // league.provider.
      const ownerIds = rosters.map((r) => r.owner_id).filter(Boolean);
      let additionalRecipients: string[] = [];
      if (provider.kind === "sleeper") {
        const { data: pressers } = await supabase
          .from("sleeper_connections")
          .select("user_id, sleeper_user_id")
          .in("sleeper_user_id", ownerIds);
        additionalRecipients = pressers?.map((p) => p.user_id as string) ?? [];
      } else if (provider.kind === "espn") {
        const { data: pressers } = await supabase
          .from("espn_connections")
          .select("user_id, espn_user_id")
          .in("espn_user_id", ownerIds);
        additionalRecipients = pressers?.map((p) => p.user_id as string) ?? [];
      }

      const recipientIds = new Set([l.user_id, ...additionalRecipients]);
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, email, unsubscribe_token")
        .in("id", [...recipientIds]);

      // Honor per-type unsubscribe flags.
      const { data: prefs } = await supabase
        .from("notification_prefs")
        .select("user_id, league_letter_email_enabled")
        .in("user_id", [...recipientIds]);
      const allowed = new Set(
        (prefs ?? [])
          .filter((p) => p.league_letter_email_enabled)
          .map((p) => p.user_id),
      );

      const appUrl =
        process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

      let canonicalShareToken: string | null = null;

      const userRecipients: string[] = [];
      const inviteRecipients: string[] = [];

      for (const p of profiles ?? []) {
        if (!p.email) continue;
        if (!allowed.has(p.id)) continue;

        if (dryRun) {
          userRecipients.push(p.email);
          continue;
        }

        const { data: inserted } = await supabase
          .from("newsletters")
          .insert({
            user_id: p.id,
            league_id: l.id,
            type: "league_letter",
            subject: result.subject,
            content_html: result.html,
            content_text: result.text,
            week_number: week,
            sent_at: new Date().toISOString(),
          })
          .select("share_token")
          .single();

        const shareToken = inserted?.share_token as string | undefined;
        if (!canonicalShareToken && shareToken) canonicalShareToken = shareToken;
        const shareUrl = shareToken ? `${appUrl}/l/${shareToken}` : undefined;

        const unsubscribeUrl = buildUnsubscribeUrl({
          token: p.unsubscribe_token,
          kind: "league_letter",
          tokenType: "user",
        });
        const html = wrapEmail({
          subject: result.subject,
          bodyHtml: result.html,
          unsubscribeUrl,
          shareUrl,
        });
        await sendEmail({
          to: p.email,
          subject: result.subject,
          html,
          text: result.text,
          headers: listUnsubscribeHeaders(unsubscribeUrl),
        });
        sent += 1;
      }

      // Leaguemate invites (non-Presser users).
      const { data: invites } = await supabase
        .from("league_invites")
        .select("email, invite_token, opted_out")
        .eq("league_id", l.id);

      const shareUrl = canonicalShareToken
        ? `${appUrl}/l/${canonicalShareToken}`
        : undefined;

      for (const inv of invites ?? []) {
        if (inv.opted_out) continue;
        if (dryRun) {
          inviteRecipients.push(inv.email as string);
          continue;
        }
        const unsubscribeUrl = buildUnsubscribeUrl({
          token: inv.invite_token,
          kind: "league_letter",
          tokenType: "invite",
        });
        const preamble = `Shared with you from ${l.league_name}. You're receiving this because your commissioner added you.`;
        const html = wrapEmail({
          subject: result.subject,
          bodyHtml: result.html,
          unsubscribeUrl,
          shareUrl,
          preamble,
        });
        await sendEmail({
          to: inv.email,
          subject: result.subject,
          html,
          text: result.text,
          headers: listUnsubscribeHeaders(unsubscribeUrl),
        });
        sent += 1;
      }

      if (dryRun) {
        dryPreviews.push({
          league: l.league_name,
          subject: result.subject,
          recipients: { users: userRecipients, invites: inviteRecipients },
          html: wrapEmail({
            subject: result.subject,
            bodyHtml: result.html,
          }),
          text: result.text,
        });
      }
    } catch (err) {
      console.error("league letter error for", l.id, err);
    }
  }

  return NextResponse.json({ sent, dryRun, dryPreviews });
}

export async function GET(request: Request) {
  return POST(request);
}
