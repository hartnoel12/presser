import Anthropic from "@anthropic-ai/sdk";
import {
  parseBlocks,
  type LetterBlock,
} from "./letter-blocks";
import {
  renderBlocksToHtml,
  renderBlocksToText,
} from "./letter-renderer";

const MODEL = "claude-sonnet-4-6";

let _client: Anthropic | null = null;
function client() {
  if (!_client) {
    _client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });
  }
  return _client;
}

export type PulseRosterEntry = {
  name: string;
  team: string | null;
  position: string | null;
  recentForm?: {
    lastN: {
      games: number;
      carries: number;
      rushYds: number;
      targets: number;
      receptions: number;
      recYds: number;
      passAtt: number;
      passYds: number;
      pointsPpr: number;
    };
    season: { games: number; pointsPpr: number };
    trend: "up" | "down" | "flat";
    note?: string;
  };
  opponentDefenseRank?: {
    opponent: string;
    rank: number;
    of: number;
    fantasyPointsAllowed: number;
  };
};

export type PulseWeather = {
  location: string;
  tempF: number;
  precipitation: number;
  windMph: number;
  summary: string;
  notable: boolean;
};

export type PulseRosterTip =
  | {
      kind: "injured_starter";
      starter: { name: string; position: string | null; team: string | null; injuryStatus?: string | null };
      replacement?: { name: string; position: string | null; team: string | null; projected: number };
    }
  | {
      kind: "suboptimal_start";
      starter: { name: string; position: string | null; team: string | null; projected: number };
      replacement: { name: string; position: string | null; team: string | null; projected: number };
      deltaProjPts: number;
    };

/**
 * Real-team (NFL fan follow) roster entry. NO fantasy fields — just raw
 * football: recent rushing/receiving/passing lines, role, injury status.
 * This is what a Patriots fan actually cares about: "Drake Maye went
 * 24/34 for 287 and a TD last week," not "he's averaging 18.4 PPR."
 */
export type RealTeamPlayerLine = {
  name: string;
  position: string | null;
  role?: string; // "QB1", "WR2", etc. (best-effort)
  recent?: {
    games: number;
    rushYds?: number;
    rushTds?: number;
    carries?: number;
    recYds?: number;
    recTds?: number;
    receptions?: number;
    targets?: number;
    passYds?: number;
    passTds?: number;
    ints?: number;
    note?: string; // natural-language hook, e.g. "287 pass yds / game over 3 games"
  };
  injuryStatus?: string; // Out / Doubtful / Questionable / IR / null
};

export type RealTeamNextGame = {
  opponent: string; // opponent abbr, e.g. "BUF"
  homeAway: "home" | "away";
  kickoff: string; // ISO
  venue?: string;
  spread?: string; // "BUF -3.5"
  overUnder?: number;
  broadcast?: string;
  record?: { wins: number; losses: number; ties?: number };
  opponentRecord?: { wins: number; losses: number; ties?: number };
};

export type PulseContext = {
  userName: string;
  sections: Array<
    | {
        kind: "fantasy";
        title: string;
        teamName?: string;
        record?: string;
        roster?: PulseRosterEntry[];
        opponentRoster?: Array<{ name: string; team: string | null }>;
        news?: Array<{ player: string; headline: string; rawText: string }>;
        weather?: PulseWeather | null;
        rosterTips?: PulseRosterTip[];
      }
    | {
        kind: "real_team";
        title: string;
        teamName: string; // NFL team abbr
        keyPlayers?: RealTeamPlayerLine[];
        nextGame?: RealTeamNextGame | null;
        news?: Array<{ player: string; headline: string; rawText: string }>;
        weather?: PulseWeather | null;
      }
  >;
};

export type H2HMeeting = {
  season: string;
  week: number;
  winner: string;
  loser: string;
  winnerPoints: number;
  loserPoints: number;
  margin: number;
  loserBenchRegret?: { benchedPoints: number } | null;
};

export type PastSeasonSummary = {
  season: string;
  champion?: string;
  standings: Array<{ manager: string; wins: number; losses: number; pointsFor: number }>;
};

export type PastLetter = {
  week: number;
  season: string;
  subject: string;
  text: string;
};

export type NextWeekMatchupCtx = {
  a: { manager: string; wins: number; losses: number };
  b: { manager: string; wins: number; losses: number };
  h2h: H2HMeeting[]; // empty if first meeting
  recentLastMeeting?: H2HMeeting;
};

export type NflWatchGame = {
  home: string;
  away: string;
  kickoff: string;
  spread?: string;
  starpower?: number;
};

export type PlayoffOddsRow = {
  manager: string;
  seed: number;
  playoffPct: number;
  byePct: number;
};

export type LetterMode = "preview" | "regular" | "final_recap";

export type FormatDetail = {
  isDynasty: boolean;
  numQbs: 1 | 2;
  numTeams: number;
  ppr: 0 | 0.5 | 1;
  tePremiumBonus: number;
  superflex: boolean;
  hasTEP: boolean;
  rosterShape: string;
};

export type LeagueLetterContext = {
  leagueName: string;
  season: string;
  weekNumber: number;
  mode: LetterMode;
  format: "redraft" | "keeper" | "dynasty";
  formatDetail: FormatDetail;
  tone: "funny_savage" | "analytical_edge" | "pure_chaos";
  nicknames: Record<string, string>;
  nflWatch: NflWatchGame[];
  playoffOdds: PlayoffOddsRow[];
  weeksRemaining: number;
  injuries: Array<{
    manager: string;
    player: string;
    position: string | null;
    team: string | null;
    status: string;
    recentNews?: string;
  }>;
  injuryToll: Array<{ manager: string; starterWeeksMissed: number }>;
  teams: Array<{
    manager: string;
    teamName?: string;
    wins: number;
    losses: number;
    ties: number;
    pointsFor: number;
    pointsAgainst: number;
    pointsPerGame: number;
    luck: number; // actual W% − expected W% by PPG rank
  }>;
  // Per-team roster snapshot (skill-position players only). Lets Claude
  // reference real players in power rankings + previews, especially critical
  // for preview mode when no starters have been played yet.
  rosters: Array<{
    manager: string;
    // Top N skill-position players on the roster, sorted by market value
    // (dynasty/keeper) or by recent PPR (redraft). Limit ~12 per team.
    players: Array<{
      name: string;
      position: string | null;
      team: string | null;
      value?: number; // 0-100 when market values are available
    }>;
  }>;
  week: {
    matchups: Array<{
      home: { manager: string; points: number };
      away: { manager: string; points: number };
      margin: number;
      winner: "home" | "away";
    }>;
    byes: string[];
    highScorer: { manager: string; points: number } | null;
    lowScorer: { manager: string; points: number } | null;
    blowout: {
      home: string;
      away: string;
      margin: number;
      winner: string;
      loser: string;
    } | null;
    nailbiter: {
      home: string;
      away: string;
      margin: number;
      winner: string;
      loser: string;
    } | null;
    highScoringLoser: { manager: string; points: number } | null;
    benchRegrets: Array<{ manager: string; benchedPoints: number }>;
  };
  streaks: Array<{ manager: string; type: "win" | "loss"; length: number }>;
  rivalries: Array<{
    a: string;
    b: string;
    aWins: number;
    bWins: number;
    lastMeeting?: { winner: string; margin: number; week: number };
  }>;
  transactions: {
    waivers: Array<{ manager: string; player: string; bid?: number }>;
    drops: Array<{ manager: string; player: string }>;
    trades: Array<{
      managers: string[];
      playersByManager: Record<string, string[]>;
    }>;
    topFaabSpend: { manager: string; amount: number } | null;
  };
  nextWeek: NextWeekMatchupCtx[];
  pastSeasons: PastSeasonSummary[];
  pastLetters: PastLetter[];
};

const toneGuidance = {
  funny_savage: {
    description:
      "Funny and savage. Roast losers by name. Celebrate winners by name. Relentless but always grounded in the actual data.",
    example: `Example sentence in this tone: "Kyle put up 94 points and still lost, which is the fantasy equivalent of getting a speeding ticket on the way to your own funeral."`,
  },
  analytical_edge: {
    description:
      "Analytical with edge. Lead with the numbers, then land a sharp observation. Never purely neutral — every data point has a take.",
    example: `Example sentence in this tone: "At +0.22 luck, Maria's 6-2 record is living on borrowed time; her schedule-adjusted PPG ranks 5th. The correction is coming."`,
  },
  pure_chaos: {
    description:
      "Pure chaos. Wild, gleeful, hyperbolic. Lean into the absurd. Make up team nicknames on the fly. Still tethered to real results but the framing is unhinged.",
    example: `Example sentence in this tone: "JAKE. TRADED. HENRY. for a backup TE and a dream. The commissioner's office has been notified. The FBI has been notified. Henry's mother has been notified."`,
  },
};

type NewsletterResult = {
  subject: string;
  html: string;
  text: string;
};

export function stripSubject(text: string): { subject: string; body: string } {
  const match = text.match(/^Subject:\s*(.+?)\n([\s\S]*)$/i);
  if (match) return { subject: match[1].trim(), body: match[2].trim() };
  const firstLine = text.split("\n")[0]?.trim() ?? "";
  return { subject: firstLine.slice(0, 120), body: text };
}

export function markdownToHtml(md: string): string {
  const lines = md.split("\n");
  const out: string[] = [];
  let inList = false;
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      continue;
    }
    if (/^###\s+/.test(line)) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      out.push(`<h3>${line.replace(/^###\s+/, "")}</h3>`);
      continue;
    }
    if (/^##\s+/.test(line)) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      out.push(`<h2>${line.replace(/^##\s+/, "")}</h2>`);
      continue;
    }
    if (/^#\s+/.test(line)) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      out.push(`<h1>${line.replace(/^#\s+/, "")}</h1>`);
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(
        `<li>${line.replace(/^[-*]\s+/, "").replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")}</li>`,
      );
      continue;
    }
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
    out.push(
      `<p>${line.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")}</p>`,
    );
  }
  if (inList) out.push("</ul>");
  return out.join("\n");
}

export async function generatePersonalPulse(
  ctx: PulseContext,
): Promise<NewsletterResult> {
  const system = `You are a sharp, knowledgeable sports analyst writing personalized morning briefings for The Presser. Write like The Athletic: clear, smart, with personality. No filler. No 7am platitudes.

CRITICAL — SPECIFICITY:
- Every claim must come from CONTEXT. Do NOT invent stats, storylines, or players.
- When a fantasy section has \`recentForm.note\` or specific numbers, USE THEM. Example: "Stevenson's averaged 19 touches over the last 3 weeks."
- When a fantasy section has \`opponentDefenseRank\`, cite it when extreme (rank <= 8 = tough, rank >= 24 = juicy).
- When \`weather.notable\` is true, surface it; otherwise skip the weather beat.
- When \`news\` has last-24h headlines, name the player + the specific situation (Q/D/IR).
- A short, numeric sentence beats a long generic one.

CRITICAL — SECTION TYPE AWARENESS:
- Sections have a \`kind\` field: "fantasy" or "real_team". They are WRITTEN DIFFERENTLY.
- "fantasy" sections are about a fantasy league roster: lineup advice, waiver calls, points-allowed matchups, flex decisions. All fantasy vocabulary is fair game.
- "real_team" sections are about an NFL team the reader roots for. WRITE PURE FOOTBALL. NEVER mention fantasy points, PPR, flex, waivers, starting/sitting, opponent fantasy-points-allowed rank, bench regrets, or any fantasy concept. Focus on the actual football game: matchup, spread, injuries (real football injuries, not "Q for your lineup"), who to watch, storylines, recent raw stat lines (rush yds, rec yds, pass yds, TDs). A Patriots fan reading about Drake Maye wants "went 24/34 for 287 last week" not "18.4 PPR."`;

  const user = `Write ${ctx.userName}'s morning briefing.

For each section in CONTEXT, use the section's \`kind\` to choose the format:

FANTASY SECTION (kind === "fantasy"):
1. Roster Check — if \`rosterTips\` has entries, LEAD WITH THIS. For each tip:
   - "injured_starter": name the starter + injury status. If a replacement is given, suggest the swap explicitly ("Swap in [Replacement] (proj X.X)").
   - "suboptimal_start": "You're starting [Starter] (proj X.X) over [Replacement] (proj Y.Y) — a Z-point swing on the bench." Use the \`deltaProjPts\` field.
   Use ⚠️ for suboptimal, 🚨 for injured. Be concise — one short line per tip.
2. Injury concern (beyond lineup) — if \`news\` has items not already surfaced in rosterTips.
3. Weather — if \`weather.notable\`. Lead 🌧️. Tie to a specific starter.
4. Matchup lean — use \`opponentDefenseRank\` to highlight 1-2 lopsided matchups.
5. Form / story to watch — cite a specific \`recentForm.note\` or \`lastN\` number.
6. Action line — "Action:" followed by one clear lineup/waiver call.

REAL_TEAM SECTION (kind === "real_team"):
1. Game preview — use \`nextGame\`: opponent, spread, record vs record, home/away, kickoff. Set the stakes in one sentence.
2. Injury / news — if \`news\` or any \`keyPlayers[].injuryStatus\` is flagged. Lead 🚨 Out/IR/Doubtful, ✅ Cleared. NO "Q for your lineup" framing — pure football.
3. Weather — if \`weather.notable\` and the game is outdoors. Frame it as a game-script factor ("17mph gusts will shrink the passing tree"), NOT a fantasy concern.
4. Story to watch — pick ONE compelling player/matchup from \`keyPlayers\` using their \`recent.note\`. E.g., "Maye went 24/34 for 287 last week — Buffalo's secondary, still without Taron Johnson, is where that trend either continues or dies."
5. DO NOT include any fantasy-points, PPR, flex, waiver, sit/start, or defense-vs-position language in real_team sections. Ever.

## header is the section \`title\`. Do not label sections "Fantasy" or "Real team" — the content speaks for itself.

Style:
- 350-500 words total across all sections.
- No "Welcome to your briefing" opener. Start with the first league/team.
- If a data field is missing, skip that beat rather than invent filler.

Output format:
Line 1 exactly: "Subject: <short subject under 80 chars>"
Line 2: blank
Then the briefing in markdown.

===== CONTEXT =====
${JSON.stringify(ctx, null, 2)}`;

  const msg = await client().messages.create({
    model: MODEL,
    max_tokens: 1800,
    system,
    messages: [{ role: "user", content: user }],
  });
  const raw = msg.content
    .filter((b) => b.type === "text")
    .map((b) => (b as { text: string }).text)
    .join("\n");
  const { subject, body } = stripSubject(raw);
  return { subject, html: markdownToHtml(body), text: body };
}

type LeagueLetterResult = NewsletterResult & {
  blocks?: LetterBlock[];
};

const BLOCKS_SCHEMA_HINT = `
You MUST output a single JSON object exactly matching this shape:
{
  "subject": "<short subject under 80 characters>",
  "blocks": [ ...one or more block objects in narrative order... ]
}

Block types (use in this order — but ONLY include those with relevant data):

1. { "type": "intro", "body": "<one or two sentence cold open. No 'Welcome to'>"}

2. RECAP — one for each completed matchup:
{ "type": "recap_matchup",
  "home": { "manager": "Alex", "points": 121.3 },
  "away": { "manager": "Maria", "points": 118.6 },
  "margin": 2.7,
  "winner": "home",
  "decisivePlayer": { "manager": "Maria", "player": "Jayden Daniels", "points": -0.1 },
  "hero":           { "manager": "Alex",  "player": "Bijan Robinson", "points": 31.4 },
  "couldaWon":      { "manager": "Maria", "starterOut": "Tank Dell", "benchIn": "Puka Nacua", "pointsGained": 14.2 },
  "narrative": "<one or two punchy sentences. Specific. The score and margin are rendered separately, do NOT repeat them in narrative.>" }

3. { "type": "spotlight", "kind": "matchup_of_week" | "razor_thin" | "high_scoring_loser" | "blowout",
    "title": "<short title>", "body": "<2-4 sentences>" }

4. POWER RANKINGS — exactly one block, one row per team:
{ "type": "power_rankings",
  "rows": [
    { "rank": 1, "manager": "Alex", "record": "7-1", "pointsPerGame": 124.3, "luck": 0.12, "note": "<one-line take>" }
  ] }

5. { "type": "lore", "title": "<title>", "body": "<2-5 sentences. Use h2h, past seasons, past letters>" }

6. PREVIEW — one for each next-week matchup:
{ "type": "preview_matchup",
  "a": { "manager": "Sam", "record": "5-3" },
  "b": { "manager": "Jake", "record": "1-7" },
  "h2hLine": "Last meeting (Wk 7 last season): Jake won by 1.3 — Sam left 34 on his bench.",
  "stakes": "<short uppercase pill, e.g. 'PLAYOFF PUSH' or 'LOSER CLOSER TO LAST'>",
  "narrative": "<one to two sentences>" }

7. { "type": "nfl_watchlist", "games": [ { "home": "DAL", "away": "PHI", "kickoff": "<ISO>", "spread": "PHI -3", "note": "<why this matters to the league>" } ] }
   Use the nflWatch input directly — pick 2-3 games with the most rostered players or biggest fantasy implications.

8. { "type": "playoff_race",
     "rows": [ { "manager": "Alex", "seed": 1, "playoffPct": 99.4, "byePct": 78.2 } ],
     "note": "<2-3 sentences explaining the race — who clinched, who is on the bubble, who is cooked>" }

9. TRADE ANALYSIS — one block per completed trade this week (data in transactions.trades):
{ "type": "trade_analysis",
  "managers": ["Alex", "Maria"],
  "playersByManager": { "Alex": ["Puka Nacua"], "Maria": ["Bijan Robinson", "Zach Charbonnet"] },
  "recentValueByManager": { "Alex": 42.1, "Maria": 18.7 },
  "verdict": "lopsided" | "fair" | "wait_and_see",
  "narrative": "<2-4 sentences: who's winning the trade right now, whose floor improved, whether it's a long-term play (keeper/dynasty) vs. short-term push (redraft)>" }

Use the "verdict" already computed in the transactions data if provided. Don't skip: if a trade exists, you MUST emit a trade_analysis block for it.

CRITICAL:
- The JSON must parse cleanly. No trailing commas. No comments.
- DO NOT include block types not listed above.
- "narrative" fields must NOT repeat the score / record / margin — those render separately.
- Specific names, specific numbers, specific events. No generic filler.
`;

export async function generateLeagueLetter(
  ctx: LeagueLetterContext,
): Promise<LeagueLetterResult> {
  const tone = toneGuidance[ctx.tone];

  const system = `You are a witty, sharp sports columnist writing the weekly league newsletter for The Presser. You have covered this specific fantasy football league for multiple seasons. You know the history. You remember that Jake once got three-peated by Maria in the finals. You remember that Alex tried to trade McCaffrey for a kicker two seasons ago and the commissioner vetoed it. You have receipts.

CRITICAL RULES:
- Every specific claim must come from the LEAGUE DATA. Do not invent scores, records, trades, or players. If the data doesn't support a claim, don't make it.
- NEVER FLIP WINNER/LOSER. For blowout and nailbiter data: use the explicit \`winner\` and \`loser\` fields — do NOT assume "home" won. For recap_matchup blocks: the \`winner: "home" | "away"\` field is authoritative; cross-check before writing "X beat Y" vs "X lost to Y".
- SPECIFICITY IS THE WHOLE GAME. "Kyle's QB kneeled for -0.1 to lose by 0.3" beats "Kyle had a tough loss."
- USE H2H HISTORY in previews: "Last meeting (Wk 7 2024) Jake lost by 1.3 and left 34 on his bench."
- USE PAST LETTERS. Thread callbacks. If you roasted someone, follow up on the pattern.
- Use real manager names. Nicknames go alongside — the joke is the contrast.
- When evaluating a team (power rankings, previews, trade context), reference specific players from \`rosters\` by name. "Alex is starting Bijan and Nacua" beats "Alex has good players."
- Bury the lede if it's funnier. Never open with "Welcome to this week's newsletter."
- Before games have been played (preview mode or Week 1 with 0-0 records), DO NOT cite \`pointsPerGame\` or \`luck\` — they are 0 / undefined. Use past-season standings instead.
- Output STRUCTURED JSON only — no markdown, no prose outside the JSON.

TONE: ${tone.description}
${tone.example}

${BLOCKS_SCHEMA_HINT}`;

  const modeDirective =
    ctx.mode === "preview"
      ? `THIS IS THE WEEK 1 SEASON PREVIEW for "${ctx.leagueName}" (${ctx.season}). No games have been played yet this season.
DO NOT include any recap_matchup blocks (no scores exist).
DO include: intro, power_rankings (pre-season, based on PAST SEASONS + offseason moves), lore (multi-season callbacks, feuds, the defending champ, payback plots), preview_matchup blocks for every Week 1 pairing in nextWeek (cite h2h from pastSeasons), nfl_watchlist, optionally playoff_race (preseason projection — say so in the note).
Preseason power rankings: rely on \`rosters\` (star-power of each team's top players) + pastSeasonStandings + rivalriesThisSeason + returning champion + new nicknames. 'Luck' and 'pointsPerGame' are undefined here — don't reference them. When listing a team's chances, name their anchor players from \`rosters\` (e.g., "Ryan enters with Bijan, Nacua, and Kittle — the ceiling is championship or bust").

playoff_race in preview: the seed + odds in \`playoffOdds\` are driven by the SAME roster-strength signal as your power rankings, so they MUST line up. If cdsimon is your #1 power ranking, cdsimon should also appear near the top of the playoff_race table. In the \`note\` field, OPEN with an explicit "preseason projection — no games played, this is a roster-based forecast" acknowledgement, and tie the top team's odds back to the roster case (e.g., "cdsimon's #1 ranking translates to the best playoff odds in the league — X% with a Y% shot at the one-seed"). DO NOT let power rankings and playoff seeds contradict each other.`
      : ctx.mode === "final_recap"
        ? `THIS IS THE FINAL SEASON RECAP for "${ctx.leagueName}" (${ctx.season}). The championship game is complete.
DO include: intro (eulogize the season), recap_matchup for the championship week's games (winner crowned), spotlight (the champion + their defining moment), power_rankings (FINAL standings), lore (season-long narratives + callbacks to earlier past letters), playoff_race ONLY if it's a "final standings" snapshot (note this is the final result).
DO NOT include: preview_matchup, nfl_watchlist (irrelevant — league's done).
Lean heavily on the season arc and past letters — season-end is the time for receipts.`
        : `THIS IS A REGULAR IN-SEASON LETTER for Week ${ctx.weekNumber} of "${ctx.leagueName}" (${ctx.season}). Games are complete.
${ctx.weeksRemaining > 0 ? `${ctx.weeksRemaining} weeks remain in the regular season — include a playoff_race block.` : "Regular season is over (playoffs ongoing) — skip playoff_race."}`;

  const formatDirective =
    ctx.format === "dynasty"
      ? `LEAGUE FORMAT: DYNASTY. Rosters carry over year to year. Past-season standings, H2H history, and multi-year narratives are load-bearing — lean on them hard. A 3-year losing streak to someone is a real story.`
      : ctx.format === "keeper"
        ? `LEAGUE FORMAT: KEEPER. Most rosters reshuffle each year but a handful of players carry over. Past-season pride and rivalries still matter, but don't assume current rosters match last year's. Kept players (if identifiable) are the continuity thread — callable out by name.`
        : `LEAGUE FORMAT: REDRAFT. Rosters fully redrawn every season. Past-season W/L records are PRIDE STATS only — reference them as bragging rights / scar tissue, NOT as predictive of this year. For preview mode, say explicitly that preseason power rankings are vibes-based; the league is starting fresh.`;

  const fd = ctx.formatDetail;
  const pprLabel =
    fd.ppr === 1 ? "full PPR" : fd.ppr === 0.5 ? "half-PPR" : "non-PPR";
  const tepDirective = fd.hasTEP
    ? `${fd.tePremiumBonus}-pt TEP — TEs score extra per reception. Market trade values (FantasyCalc) DO NOT account for TEP, so tight ends are worth MORE than their displayed value shows. Flag that in any trade_analysis involving a TE and in TE-related preview lines.`
    : "standard TE scoring";
  const sflxDirective = fd.superflex
    ? "SUPERFLEX — QBs can be played in the flex slot. QB trade values are ~2x 1QB leagues; a trade that ships a QB is always high-leverage. Mention this when QBs are involved in a trade or when a manager has QB depth."
    : "standard 1QB starting lineup";
  const rosterLine = fd.rosterShape ? `Starting lineup: ${fd.rosterShape}.` : "";

  const shapeDirective = `LEAGUE SHAPE: ${fd.numQbs}QB (${sflxDirective}), ${pprLabel}, ${tepDirective}. ${rosterLine}`;

  const user = `${modeDirective}

${formatDirective}

${shapeDirective}

${ctx.injuries.length > 0 ? `INJURY NOTE: ${ctx.injuries.length} starters are currently flagged. Work the most severe ones into the relevant recap_matchup or preview_matchup narratives ("Maria already without McCaffrey…"). Don't make a separate injury block.` : ""}
${ctx.transactions.trades.length > 0 ? `TRADES THIS WEEK: ${ctx.transactions.trades.length} — emit a trade_analysis block for EACH one.` : ""}
Manager nicknames: ${JSON.stringify(ctx.nicknames)}.

===== LEAGUE DATA =====
${JSON.stringify(
  {
    season: ctx.season,
    teams: ctx.teams,
    rosters: ctx.rosters,
    thisWeek: ctx.week,
    injuries: ctx.injuries,
    injuryToll: ctx.injuryToll.filter((t) => t.starterWeeksMissed > 0),
    streaks: ctx.streaks,
    rivalriesThisSeason: ctx.rivalries.slice(0, 5),
    transactions: ctx.transactions,
    nextWeek: ctx.nextWeek,
    nflWatch: ctx.nflWatch,
    playoffOdds: ctx.playoffOdds,
    pastSeasonStandings: ctx.pastSeasons.map((s) => ({
      season: s.season,
      // Just top 4 finishers — enough for "X hasn't made the playoffs since 2023" callbacks.
      topFour: s.standings.slice(0, 4),
    })),
  },
  null,
  2,
)}

===== PAST LEAGUE LETTERS (subject + opening) =====
${
  ctx.pastLetters.length === 0
    ? "(none yet — this is the first letter of the season)"
    : ctx.pastLetters
        .slice(0, 4)
        .map(
          (p) =>
            `Week ${p.week}: "${p.subject}" — ${p.text.slice(0, 250).replace(/\s+/g, " ")}…`,
        )
        .join("\n")
}`;

  const msg = await client().messages.create({
    model: MODEL,
    max_tokens: 4000,
    system,
    messages: [{ role: "user", content: user }],
  });
  const raw = msg.content
    .filter((b) => b.type === "text")
    .map((b) => (b as { text: string }).text)
    .join("\n");

  // Try structured parse first.
  const parsed = parseStructured(raw);
  if (parsed) {
    return {
      subject: parsed.subject,
      html: renderBlocksToHtml(parsed.blocks),
      text: renderBlocksToText(parsed.blocks),
      blocks: parsed.blocks,
    };
  }

  // Fallback: treat the response as the legacy markdown format. Better to
  // ship something than nothing.
  const { subject, body } = stripSubject(raw);
  return { subject, html: markdownToHtml(body), text: body };
}

function parseStructured(
  raw: string,
): { subject: string; blocks: LetterBlock[] } | null {
  try {
    const cleaned = raw
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```\s*$/i, "");
    const obj = JSON.parse(cleaned) as {
      subject?: string;
      blocks?: unknown;
    };
    if (typeof obj.subject !== "string") return null;
    const blocks = parseBlocks(JSON.stringify(obj.blocks));
    if (!blocks) return null;
    return { subject: obj.subject.slice(0, 120), blocks };
  } catch {
    return null;
  }
}
