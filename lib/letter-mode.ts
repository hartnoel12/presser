import type { LeagueFormat, SleeperLeague } from "@/types";

export type LetterMode = "preview" | "regular" | "final_recap" | "skip";

/**
 * Detect league format from Sleeper's `settings.type` (0=redraft, 1=keeper,
 * 2=dynasty). Defaults to redraft when unknown — safer to under-index on
 * past-season data than to lean on it when rosters don't actually carry over.
 */
export function detectLeagueFormat(
  league: Pick<SleeperLeague, "settings">,
): LeagueFormat {
  const t = league.settings?.type;
  if (t === 2) return "dynasty";
  if (t === 1) return "keeper";
  return "redraft";
}

/** Number of playoff rounds, inferred from playoff_teams. 6 teams → 3 rounds. */
export function playoffRounds(teams: number | undefined): number {
  if (!teams || teams < 2) return 3;
  return Math.ceil(Math.log2(teams));
}

/**
 * Decide what kind of letter (if any) to send for a league on the cron tick
 * that targets a given NFL week + season_type.
 *
 * The cron runs Thursday mornings. Mapping:
 *   NFL week 1 (before games):              preview
 *   NFL week 2 .. lastPlayedWeek:            regular (recap previous NFL week)
 *   NFL week lastPlayedWeek + 1:             final_recap (recap championship)
 *   anything else:                           skip
 *
 * lastPlayedWeek = (playoff_week_start - 1) + playoffRounds(playoff_teams)
 *   • playoff_week_start = first week of playoffs (defaults to 15)
 *   • For 6-team brackets that puts the championship at playoff_week_start + 2.
 */
export function decideLetterMode(
  nflWeek: number,
  seasonType: string,
  league: Pick<SleeperLeague, "settings">,
): LetterMode {
  if (seasonType !== "regular" && seasonType !== "post") return "skip";

  const settings = league.settings ?? {};
  const playoffStart =
    typeof settings.playoff_week_start === "number"
      ? settings.playoff_week_start
      : 15;
  const rounds = playoffRounds(
    typeof settings.playoff_teams === "number"
      ? settings.playoff_teams
      : 6,
  );
  const lastPlayedWeek = playoffStart - 1 + rounds;

  if (nflWeek === 1) return "preview";
  if (nflWeek >= 2 && nflWeek <= lastPlayedWeek) return "regular";
  if (nflWeek === lastPlayedWeek + 1) return "final_recap";
  return "skip";
}

export type ValueFormat = {
  isDynasty: boolean;
  // 1 for standard, 2 for superflex / 2QB leagues.
  numQbs: 1 | 2;
  numTeams: number;
  // Rounded to nearest of {0, 0.5, 1}.
  ppr: 0 | 0.5 | 1;
  // Tight-End Premium bonus (extra points per reception). 0 = no TEP.
  tePremiumBonus: number;
  superflex: boolean;
  hasTEP: boolean;
  // Human-readable starting-lineup summary: "1QB · 2RB · 3WR · 1TE · 1FLEX · SFLX".
  rosterShape: string;
};

function roundPpr(raw: number | undefined): 0 | 0.5 | 1 {
  if (typeof raw !== "number") return 1;
  if (raw >= 0.75) return 1;
  if (raw >= 0.25) return 0.5;
  return 0;
}

function formatRosterShape(positions: string[] | undefined): string {
  if (!positions?.length) return "";
  const exclude = new Set(["BN", "IR", "TAXI"]);
  const starters = positions.filter((p) => !exclude.has(p));
  // Tally contiguous position types preserving readable order.
  const order: string[] = [];
  const counts = new Map<string, number>();
  for (const p of starters) {
    if (!counts.has(p)) order.push(p);
    counts.set(p, (counts.get(p) ?? 0) + 1);
  }
  // Canonical sort: QB, RB, WR, TE, FLEX, SUPER_FLEX, K, DEF, others.
  const rank: Record<string, number> = {
    QB: 0,
    RB: 1,
    WR: 2,
    TE: 3,
    FLEX: 4,
    SUPER_FLEX: 5,
    OP: 5,
    K: 6,
    DEF: 7,
    DL: 8,
    LB: 8,
    DB: 8,
    IDP_FLEX: 9,
  };
  const labels: Record<string, string> = {
    SUPER_FLEX: "SFLX",
    OP: "SFLX",
    FLEX: "FLEX",
  };
  order.sort(
    (a, b) =>
      (rank[a] ?? 99) - (rank[b] ?? 99) || a.localeCompare(b),
  );
  return order
    .map((p) => {
      const n = counts.get(p) ?? 0;
      const label = labels[p] ?? p;
      return `${n}${label}`;
    })
    .join(" · ");
}

/**
 * Derive everything we need for league-format-aware trade valuation + prompt
 * context. Composes `detectLeagueFormat` and reads roster + scoring settings
 * to classify the league.
 */
export function deriveValueFormat(
  league: SleeperLeague,
): ValueFormat {
  const format = detectLeagueFormat(league);
  const scoring = league.scoring_settings ?? {};
  const settings = league.settings ?? {};
  const roster = league.roster_positions ?? [];

  const hasSflxSlot = roster.includes("SUPER_FLEX") || roster.includes("OP");
  const qbSlots = roster.filter((p) => p === "QB").length;
  const settingsNumQbs =
    typeof settings.num_qbs === "number" ? settings.num_qbs : undefined;

  let numQbs: 1 | 2 = 1;
  if (settingsNumQbs && settingsNumQbs >= 2) numQbs = 2;
  else if (hasSflxSlot) numQbs = 2;
  else if (qbSlots >= 2) numQbs = 2;

  const ppr = roundPpr(scoring.rec);

  const tePremiumBonus =
    typeof scoring.bonus_rec_te === "number"
      ? scoring.bonus_rec_te
      : typeof scoring.rec_te_bonus === "number"
        ? scoring.rec_te_bonus
        : 0;

  return {
    isDynasty: format === "dynasty",
    numQbs,
    numTeams: league.total_rosters ?? 12,
    ppr,
    tePremiumBonus,
    superflex: numQbs === 2,
    hasTEP: tePremiumBonus > 0,
    rosterShape: formatRosterShape(roster),
  };
}
