import type { PlayerStatLine } from "./sleeper";

export type FormAverages = {
  games: number;
  carries: number;
  rushYds: number;
  rushTds: number;
  targets: number;
  receptions: number;
  recYds: number;
  recTds: number;
  passAtt: number;
  passYds: number;
  passTds: number;
  ints: number;
  pointsPpr: number;
};

export type PlayerForm = {
  lastN: FormAverages;
  season: FormAverages;
  trend: "up" | "down" | "flat";
  note?: string; // short natural-language hook, e.g. "22 touches / game over last 3 weeks"
};

function zeroAverages(): FormAverages {
  return {
    games: 0,
    carries: 0,
    rushYds: 0,
    rushTds: 0,
    targets: 0,
    receptions: 0,
    recYds: 0,
    recTds: 0,
    passAtt: 0,
    passYds: 0,
    passTds: 0,
    ints: 0,
    pointsPpr: 0,
  };
}

function average(
  lines: PlayerStatLine[],
): FormAverages {
  const out = zeroAverages();
  if (lines.length === 0) return out;
  for (const l of lines) {
    out.carries += l.rush_att ?? 0;
    out.rushYds += l.rush_yd ?? 0;
    out.rushTds += l.rush_td ?? 0;
    out.targets += l.rec_tgt ?? 0;
    out.receptions += l.rec ?? 0;
    out.recYds += l.rec_yd ?? 0;
    out.recTds += l.rec_td ?? 0;
    out.passAtt += l.pass_att ?? 0;
    out.passYds += l.pass_yd ?? 0;
    out.passTds += l.pass_td ?? 0;
    out.ints += l.pass_int ?? 0;
    out.pointsPpr += l.pts_ppr ?? 0;
  }
  const n = lines.length;
  const round = (v: number) => Math.round((v / n) * 10) / 10;
  return {
    games: n,
    carries: round(out.carries),
    rushYds: round(out.rushYds),
    rushTds: round(out.rushTds),
    targets: round(out.targets),
    receptions: round(out.receptions),
    recYds: round(out.recYds),
    recTds: round(out.recTds),
    passAtt: round(out.passAtt),
    passYds: round(out.passYds),
    passTds: round(out.passTds),
    ints: round(out.ints),
    pointsPpr: round(out.pointsPpr),
  };
}

function pickNote(
  position: string | null,
  lastN: FormAverages,
): string | undefined {
  if (lastN.games === 0) return undefined;
  const wk = `over last ${lastN.games} game${lastN.games === 1 ? "" : "s"}`;
  switch (position) {
    case "QB":
      return `${lastN.passYds.toFixed(0)} pass yds + ${lastN.rushYds.toFixed(0)} rush / game ${wk}`;
    case "RB": {
      const touches = lastN.carries + lastN.receptions;
      return `${touches.toFixed(1)} touches / ${lastN.rushYds.toFixed(0)} rush yds / game ${wk}`;
    }
    case "WR":
    case "TE":
      return `${lastN.targets.toFixed(1)} tgts / ${lastN.receptions.toFixed(1)} rec / ${lastN.recYds.toFixed(0)} yds ${wk}`;
    default:
      return `${lastN.pointsPpr.toFixed(1)} PPR / game ${wk}`;
  }
}

/**
 * Summarize a player's recent form vs. season baseline.
 *
 * `recentLines` should already be the most-recent N games (chronological order
 * doesn't matter for averaging). `allSeasonLines` covers every game this
 * season. If there isn't enough data, the returned PlayerForm will reflect
 * whatever exists, with lastN.games = 0 if the player has no recent data.
 */
export function summarizePlayerForm(
  recentLines: PlayerStatLine[],
  allSeasonLines: PlayerStatLine[],
  position: string | null,
): PlayerForm {
  const lastN = average(recentLines);
  const season = average(allSeasonLines);

  let trend: "up" | "down" | "flat" = "flat";
  if (season.games >= 3 && lastN.games > 0) {
    const delta = lastN.pointsPpr - season.pointsPpr;
    if (delta >= 2.5) trend = "up";
    else if (delta <= -2.5) trend = "down";
  }

  return {
    lastN,
    season,
    trend,
    note: pickNote(position, lastN),
  };
}

// ── Defense-vs-position ─────────────────────────────────────────────────────

export type DefenseVsPositionRow = {
  team: string;
  position: string;
  fantasyPointsAllowed: number; // per game
  games: number;
  rank: number; // 1 = stingiest, 32 = worst
  of: number;
};

export type DefenseVsPositionTable = {
  rows: DefenseVsPositionRow[];
  lookup: (team: string, position: string) => DefenseVsPositionRow | undefined;
};

/**
 * Build a points-allowed-per-position table.
 *
 * Inputs:
 *  - weeks: array of `{ stats, opponentByTeam }` where `opponentByTeam[TEAM]`
 *    is the team that TEAM played that week (from ESPN scoreboard).
 *  - playersById: team + position per player.
 *
 * For each (opponent, position) pair we sum fantasy points scored by players
 * of that position whose team played that opponent. Divide by games played
 * against (typically 1 per week) to get per-game allowed. Rank 1..32.
 */
export function computeDefenseVsPosition(
  weeks: Array<{
    stats: Record<string, PlayerStatLine>;
    opponentByTeam: Record<string, string>;
  }>,
  playersById: Record<string, { team: string | null; position: string | null }>,
  positions: string[] = ["QB", "RB", "WR", "TE"],
): DefenseVsPositionTable {
  // agg[opponent][position] = { points, games (distinct weeks) }
  const agg = new Map<string, Map<string, { points: number; weeks: Set<number> }>>();

  weeks.forEach((w, weekIdx) => {
    for (const [pid, line] of Object.entries(w.stats)) {
      const p = playersById[pid];
      if (!p?.team || !p.position) continue;
      if (!positions.includes(p.position)) continue;
      const opp = w.opponentByTeam[p.team];
      if (!opp) continue;
      const pts = line.pts_ppr ?? line.pts_half_ppr ?? line.pts_std ?? 0;
      if (!agg.has(opp)) agg.set(opp, new Map());
      const byPos = agg.get(opp)!;
      if (!byPos.has(p.position)) byPos.set(p.position, { points: 0, weeks: new Set() });
      const cell = byPos.get(p.position)!;
      cell.points += pts;
      cell.weeks.add(weekIdx);
    }
  });

  const rows: DefenseVsPositionRow[] = [];
  for (const pos of positions) {
    const perTeam: Array<{ team: string; avg: number; games: number }> = [];
    for (const [team, byPos] of agg.entries()) {
      const c = byPos.get(pos);
      if (!c || c.weeks.size === 0) continue;
      perTeam.push({
        team,
        avg: c.points / c.weeks.size,
        games: c.weeks.size,
      });
    }
    // Rank 1 = stingiest (lowest fantasy points allowed).
    perTeam.sort((a, b) => a.avg - b.avg);
    const of = perTeam.length;
    perTeam.forEach((r, i) => {
      rows.push({
        team: r.team,
        position: pos,
        fantasyPointsAllowed: Math.round(r.avg * 10) / 10,
        games: r.games,
        rank: i + 1,
        of,
      });
    });
  }

  const byKey = new Map(rows.map((r) => [`${r.team}:${r.position}`, r]));
  return {
    rows,
    lookup: (team, position) => byKey.get(`${team}:${position}`),
  };
}
