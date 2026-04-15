// Structured League Letter blocks. Claude returns an array of these as JSON;
// we render them to React components for the UI and to email-safe HTML for Resend.

export type RecapMatchupBlock = {
  type: "recap_matchup";
  home: { manager: string; points: number };
  away: { manager: string; points: number };
  margin: number;
  winner: "home" | "away";
  decisivePlayer?: { manager: string; player: string; points: number };
  hero?: { manager: string; player: string; points: number };
  couldaWon?: {
    manager: string;
    starterOut: string;
    benchIn: string;
    pointsGained: number;
  };
  narrative: string;
};

export type SpotlightBlock = {
  type: "spotlight";
  kind: "matchup_of_week" | "razor_thin" | "high_scoring_loser" | "blowout";
  title: string;
  body: string;
};

export type PowerRankingBlock = {
  type: "power_rankings";
  rows: Array<{
    rank: number;
    manager: string;
    record: string;
    pointsPerGame: number;
    luck: number;
    note: string;
  }>;
};

export type LoreBlock = {
  type: "lore";
  title: string;
  body: string;
};

export type PreviewMatchupBlock = {
  type: "preview_matchup";
  a: { manager: string; record: string };
  b: { manager: string; record: string };
  h2hLine?: string;
  stakes?: string;
  narrative: string;
};

export type NflWatchlistBlock = {
  type: "nfl_watchlist";
  games: Array<{
    home: string;
    away: string;
    kickoff: string;
    spread?: string;
    note?: string;
  }>;
};

export type PlayoffRaceBlock = {
  type: "playoff_race";
  rows: Array<{
    manager: string;
    seed: number;
    playoffPct: number;
    byePct: number;
  }>;
  note: string;
};

export type TradeAnalysisBlock = {
  type: "trade_analysis";
  managers: string[];
  playersByManager: Record<string, string[]>;
  recentValueByManager?: Record<string, number>;
  verdict?: "lopsided" | "fair" | "wait_and_see";
  narrative: string;
};

export type IntroBlock = {
  type: "intro";
  body: string;
};

export type LetterBlock =
  | IntroBlock
  | RecapMatchupBlock
  | SpotlightBlock
  | PowerRankingBlock
  | LoreBlock
  | PreviewMatchupBlock
  | NflWatchlistBlock
  | PlayoffRaceBlock
  | TradeAnalysisBlock;

export function isLetterBlock(x: unknown): x is LetterBlock {
  if (!x || typeof x !== "object") return false;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const t = (x as any).type;
  return [
    "intro",
    "recap_matchup",
    "spotlight",
    "power_rankings",
    "lore",
    "preview_matchup",
    "nfl_watchlist",
    "playoff_race",
    "trade_analysis",
  ].includes(t);
}

export function parseBlocks(jsonText: string): LetterBlock[] | null {
  try {
    // Tolerate Claude wrapping output in ```json fences
    const cleaned = jsonText
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```\s*$/i, "");
    const parsed = JSON.parse(cleaned);
    const blocks = Array.isArray(parsed) ? parsed : parsed.blocks;
    if (!Array.isArray(blocks)) return null;
    const valid = blocks.filter(isLetterBlock);
    if (valid.length === 0) return null;
    return valid;
  } catch {
    return null;
  }
}
