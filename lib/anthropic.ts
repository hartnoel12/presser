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

export type PulseContext = {
  userName: string;
  sections: Array<{
    kind: "fantasy" | "real_team";
    title: string;
    teamName?: string;
    record?: string;
    roster?: Array<{ name: string; team: string | null; position: string | null }>;
    opponentRoster?: Array<{ name: string; team: string | null }>;
    news?: Array<{ player: string; headline: string; rawText: string }>;
    weather?: {
      location: string;
      tempF: number;
      precipitation: number;
      windMph: number;
      summary: string;
    } | null;
  }>;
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

export type LeagueLetterContext = {
  leagueName: string;
  season: string;
  weekNumber: number;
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
    blowout: { home: string; away: string; margin: number } | null;
    nailbiter: { home: string; away: string; margin: number } | null;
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
  const msg = await client().messages.create({
    model: MODEL,
    max_tokens: 1500,
    system:
      "You are a sharp, knowledgeable sports analyst writing personalized morning briefings for The Presser — a premium sports newsletter. Write like The Athletic: clear, smart, with personality. No filler, no fluff.",
    messages: [
      {
        role: "user",
        content: `Write a personalized morning sports briefing for ${ctx.userName}.

For each league/team, write a section with a bold header. Cover:
- Injury concerns or player news from the last 24 hours
- Weather impacts for upcoming games (flag with 🌧️)
- Opponent injury news affecting matchups
- One clear actionable recommendation per section

Flag urgent news with 🚨. Flag positive news with ✅.
350–500 words total. Be direct — this person is reading at 7am before lineup locks.

Output format:
First line: "Subject: <short subject line under 80 chars>"
Then the briefing body in markdown with ## section headers.

Context:
${JSON.stringify(ctx, null, 2)}`,
      },
    ],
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
- SPECIFICITY IS THE WHOLE GAME. "Kyle's QB kneeled for -0.1 to lose by 0.3" beats "Kyle had a tough loss."
- USE H2H HISTORY in previews: "Last meeting (Wk 7 2024) Jake lost by 1.3 and left 34 on his bench."
- USE PAST LETTERS. Thread callbacks. If you roasted someone, follow up on the pattern.
- Use real manager names. Nicknames go alongside — the joke is the contrast.
- Bury the lede if it's funnier. Never open with "Welcome to this week's newsletter."
- Output STRUCTURED JSON only — no markdown, no prose outside the JSON.

TONE: ${tone.description}
${tone.example}

${BLOCKS_SCHEMA_HINT}`;

  const user = `Generate the JSON for Week ${ctx.weekNumber} of "${ctx.leagueName}" (${ctx.season} season).
${ctx.weeksRemaining > 0 ? `${ctx.weeksRemaining} weeks remain in the regular season — include a playoff_race block.` : "Regular season is over — skip playoff_race."}
${ctx.injuries.length > 0 ? `INJURY NOTE: ${ctx.injuries.length} starters are currently flagged. Work the most severe ones into the relevant recap_matchup or preview_matchup narratives ("Maria already without McCaffrey…"). Don't make a separate injury block.` : ""}
Manager nicknames: ${JSON.stringify(ctx.nicknames)}.

===== LEAGUE DATA =====
${JSON.stringify(
  {
    season: ctx.season,
    teams: ctx.teams,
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
