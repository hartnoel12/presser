import type {
  SleeperLeagueUser,
  SleeperMatchup,
  SleeperPlayer,
  SleeperRoster,
  SleeperTransaction,
} from "@/types";

export type TeamSnapshot = {
  rosterId: number;
  ownerId: string;
  manager: string;
  teamName?: string;
  wins: number;
  losses: number;
  ties: number;
  pointsFor: number;
  pointsAgainst: number;
  pointsPerGame: number;
  // Win% based on points-for rank (how they'd do in a round-robin)
  expectedWinPct: number;
  luck: number;
};

export type InjuryNote = {
  manager: string;
  player: string;
  position: string | null;
  team: string | null;
  status: string;
  recentNews?: string;
};

const INJURY_FLAGS = new Set([
  "Out",
  "IR",
  "Doubtful",
  "Questionable",
  "PUP",
  "NA",
  "Sus",
]);

const INJURY_SEVERITY: Record<string, number> = {
  IR: 5,
  Out: 4,
  PUP: 4,
  Doubtful: 3,
  Questionable: 2,
  NA: 1,
  Sus: 1,
};

export function detectInjuries(
  rosters: Array<{
    owner_id: string;
    starters: string[] | null;
    players: string[] | null;
  }>,
  users: Array<{ user_id: string; display_name: string }>,
  players: Record<
    string,
    {
      first_name: string;
      last_name: string;
      full_name?: string;
      position: string | null;
      team: string | null;
      injury_status?: string | null;
    }
  >,
  newsByPlayer: Record<string, string> = {},
): InjuryNote[] {
  const managerByOwner = new Map(users.map((u) => [u.user_id, u.display_name]));
  const out: InjuryNote[] = [];
  for (const r of rosters) {
    const manager = managerByOwner.get(r.owner_id);
    if (!manager) continue;
    const ids = r.starters?.length ? r.starters : (r.players ?? []);
    for (const pid of ids) {
      const p = players[pid];
      if (!p?.injury_status) continue;
      if (!INJURY_FLAGS.has(p.injury_status)) continue;
      const name = p.full_name ?? `${p.first_name} ${p.last_name}`;
      out.push({
        manager,
        player: name,
        position: p.position,
        team: p.team,
        status: p.injury_status,
        recentNews: newsByPlayer[name.toLowerCase()],
      });
    }
  }
  return out.sort(
    (a, b) =>
      (INJURY_SEVERITY[b.status] ?? 0) - (INJURY_SEVERITY[a.status] ?? 0),
  );
}

export type InjuryTally = {
  manager: string;
  starterWeeksMissed: number;
};

/**
 * Approximate season-long injury toll: count starter slots in each completed
 * week whose player CURRENTLY carries an Out/IR/Doubtful/PUP status. This is
 * a heuristic since Sleeper doesn't expose historical injury status — but
 * "still hurt now" usually correlates with "was hurt then" for chronic stuff.
 */
export function tallyInjuryToll(
  weekStarters: Array<{ rosterOwner: string; starterIds: string[] }>,
  users: Array<{ user_id: string; display_name: string }>,
  players: Record<string, { injury_status?: string | null }>,
): InjuryTally[] {
  const managerByOwner = new Map(users.map((u) => [u.user_id, u.display_name]));
  const FLAGGED = new Set(["Out", "IR", "Doubtful", "PUP"]);
  const tally = new Map<string, number>();
  for (const w of weekStarters) {
    const mgr = managerByOwner.get(w.rosterOwner);
    if (!mgr) continue;
    let missed = 0;
    for (const pid of w.starterIds) {
      const p = players[pid];
      if (p?.injury_status && FLAGGED.has(p.injury_status)) missed += 1;
    }
    tally.set(mgr, (tally.get(mgr) ?? 0) + missed);
  }
  return [...tally.entries()]
    .map(([manager, starterWeeksMissed]) => ({ manager, starterWeeksMissed }))
    .sort((a, b) => b.starterWeeksMissed - a.starterWeeksMissed);
}

export type StarterPerf = {
  playerId: string;
  playerName: string;
  position: string | null;
  team: string | null;
  points: number;
};

export type MatchupDetail = {
  home: {
    manager: string;
    rosterId: number;
    points: number;
    starters: StarterPerf[];
  };
  away: {
    manager: string;
    rosterId: number;
    points: number;
    starters: StarterPerf[];
  };
  margin: number;
  winner: "home" | "away";
  // Starter on losing side whose underperformance explains the loss
  // (lowest-points starter who fell below the margin).
  decisivePlayer: {
    side: "home" | "away";
    manager: string;
    player: StarterPerf;
  } | null;
  // Starter on winning side whose points most exceeded the margin.
  hero: {
    side: "home" | "away";
    manager: string;
    player: StarterPerf;
  } | null;
  // "Lineup that would've won" — swap the worst starter for the best bench
  // option that plays the same position; flag only if it would flip the result.
  couldaWon: {
    manager: string;
    starterOut: StarterPerf;
    benchIn: StarterPerf;
    pointsGained: number;
  } | null;
  razorThin: boolean;
};

export type WeekNarrative = {
  weekNumber: number;
  matchups: MatchupDetail[];
  byeRosterIds: number[];
  highScorer: { manager: string; points: number } | null;
  lowScorer: { manager: string; points: number } | null;
  // `winner` / `loser` are the manager names explicitly; `home`/`away` is
  // the raw pairing and should NOT be assumed to be the winner/loser.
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
  benchRegrets: Array<{
    manager: string;
    benchedPoints: number;
    totalMissed: number;
  }>;
};

export type StreakSummary = {
  manager: string;
  type: "win" | "loss";
  length: number;
};

export type RivalrySummary = {
  a: string;
  b: string;
  aWins: number;
  bWins: number;
  lastMeeting?: { winner: string; margin: number; week: number };
};

export type TradeSummary = {
  rosterIds: number[];
  managers: string[];
  playersByManager: Record<string, string[]>;
  /**
   * Sum of recent (last-N weeks) PPR points for each manager's incoming
   * haul. Optional — only populated when recent-stats data is available.
   */
  recentValueByManager?: Record<string, number>;
  /**
   * Coarse verdict: `lopsided` when one side has ≥2× the recent value of
   * the other, `fair` when within 30%, else `wait_and_see`. Undefined
   * without value data.
   */
  verdict?: "lopsided" | "fair" | "wait_and_see";
};

export type TransactionsSummary = {
  waivers: Array<{ manager: string; player: string; bid?: number }>;
  drops: Array<{ manager: string; player: string }>;
  trades: TradeSummary[];
  topFaabSpend: { manager: string; amount: number } | null;
};

export function buildTeamSnapshots(
  rosters: SleeperRoster[],
  users: SleeperLeagueUser[],
): TeamSnapshot[] {
  const byOwner = new Map(users.map((u) => [u.user_id, u]));
  const results = rosters.map((r) => {
    const u = byOwner.get(r.owner_id);
    const games = r.settings.wins + r.settings.losses + (r.settings.ties ?? 0);
    const ppg = games > 0 ? r.settings.fpts / games : 0;
    return {
      rosterId: r.roster_id,
      ownerId: r.owner_id,
      manager: u?.display_name ?? "Unknown",
      teamName: u?.metadata?.team_name,
      wins: r.settings.wins,
      losses: r.settings.losses,
      ties: r.settings.ties ?? 0,
      pointsFor: r.settings.fpts,
      pointsAgainst: r.settings.fpts_against ?? 0,
      pointsPerGame: ppg,
      expectedWinPct: 0,
      luck: 0,
    } as TeamSnapshot;
  });

  // Expected W% by PPG rank: round-robin probability.
  const byPpg = [...results].sort((a, b) => b.pointsPerGame - a.pointsPerGame);
  const n = byPpg.length;
  byPpg.forEach((t, idx) => {
    const expected = n > 1 ? (n - 1 - idx) / (n - 1) : 0.5;
    const actual =
      t.wins + t.losses + t.ties > 0
        ? (t.wins + 0.5 * t.ties) / (t.wins + t.losses + t.ties)
        : 0.5;
    t.expectedWinPct = expected;
    t.luck = actual - expected;
  });
  return results;
}

function playerPerf(
  pid: string,
  points: number,
  players: Record<string, SleeperPlayer>,
): StarterPerf {
  const p = players[pid];
  return {
    playerId: pid,
    playerName: p?.full_name ?? (p ? `${p.first_name} ${p.last_name}` : pid),
    position: p?.position ?? null,
    team: p?.team ?? null,
    points,
  };
}

function buildMatchupDetail(
  a: SleeperMatchup,
  b: SleeperMatchup,
  aT: TeamSnapshot,
  bT: TeamSnapshot,
  players: Record<string, SleeperPlayer>,
): MatchupDetail {
  const margin = Math.abs(a.points - b.points);
  const winner: "home" | "away" = a.points >= b.points ? "home" : "away";

  function starters(m: SleeperMatchup): StarterPerf[] {
    if (!m.starters || !m.starters_points) return [];
    return m.starters.map((pid, i) =>
      playerPerf(pid, m.starters_points?.[i] ?? 0, players),
    );
  }

  const homeStarters = starters(a);
  const awayStarters = starters(b);

  const loser: "home" | "away" = winner === "home" ? "away" : "home";
  const loserStarters = loser === "home" ? homeStarters : awayStarters;
  const winnerStarters = loser === "home" ? awayStarters : homeStarters;
  const loserTeam = loser === "home" ? aT : bT;
  const winnerTeam = loser === "home" ? bT : aT;

  // Decisive player: the losing team's lowest-scoring starter whose points
  // fall BELOW the margin — i.e., if they'd just scored the margin, the team
  // would have won. Prefer QBs/RBs/WRs over DEF/K where negative points are
  // less meaningful.
  let decisivePlayer: MatchupDetail["decisivePlayer"] = null;
  const lowestLosers = [...loserStarters].sort((x, y) => x.points - y.points);
  for (const p of lowestLosers) {
    if (p.points < margin) {
      decisivePlayer = {
        side: loser,
        manager: loserTeam.manager,
        player: p,
      };
      break;
    }
  }

  // Hero: winning team's starter whose points most exceeded the margin.
  let hero: MatchupDetail["hero"] = null;
  const topWinners = [...winnerStarters].sort((x, y) => y.points - x.points);
  const top = topWinners[0];
  if (top && top.points > margin) {
    hero = {
      side: winner,
      manager: winnerTeam.manager,
      player: top,
    };
  }

  // Coulda-won: worst starter on losing side vs best-same-position bench.
  let couldaWon: MatchupDetail["couldaWon"] = null;
  const loserRaw = loser === "home" ? a : b;
  if (
    loserRaw.players &&
    loserRaw.starters &&
    loserRaw.players_points &&
    loserStarters.length > 0
  ) {
    const starterSet = new Set(loserRaw.starters);
    const worstStarter = [...loserStarters].sort(
      (x, y) => x.points - y.points,
    )[0];
    const worstPos = worstStarter.position;
    let best: StarterPerf | null = null;
    for (const pid of loserRaw.players) {
      if (starterSet.has(pid)) continue;
      const pts = loserRaw.players_points[pid] ?? 0;
      const perf = playerPerf(pid, pts, players);
      // Same position (or flex-compatible) — simple filter: same position only.
      if (perf.position !== worstPos) continue;
      if (!best || perf.points > best.points) best = perf;
    }
    if (best) {
      const gained = best.points - worstStarter.points;
      if (gained > margin && gained > 0) {
        couldaWon = {
          manager: loserTeam.manager,
          starterOut: worstStarter,
          benchIn: best,
          pointsGained: gained,
        };
      }
    }
  }

  return {
    home: {
      manager: aT.manager,
      rosterId: a.roster_id,
      points: a.points,
      starters: homeStarters,
    },
    away: {
      manager: bT.manager,
      rosterId: b.roster_id,
      points: b.points,
      starters: awayStarters,
    },
    margin,
    winner,
    decisivePlayer,
    hero,
    couldaWon,
    razorThin: margin > 0 && margin < 2,
  };
}

/** Pair matchups by matchup_id. Single-entry groups are byes. */
export function buildWeekNarrative(
  weekNumber: number,
  matchups: SleeperMatchup[],
  teamById: Map<number, TeamSnapshot>,
  players: Record<string, SleeperPlayer> = {},
): WeekNarrative {
  const groups = new Map<number, SleeperMatchup[]>();
  for (const m of matchups) {
    if (!groups.has(m.matchup_id)) groups.set(m.matchup_id, []);
    groups.get(m.matchup_id)!.push(m);
  }

  const mx: MatchupDetail[] = [];
  const byes: number[] = [];
  for (const pair of groups.values()) {
    if (pair.length === 1) {
      byes.push(pair[0].roster_id);
      continue;
    }
    if (pair.length !== 2) continue;
    const [a, b] = pair;
    const aT = teamById.get(a.roster_id);
    const bT = teamById.get(b.roster_id);
    if (!aT || !bT) continue;
    mx.push(buildMatchupDetail(a, b, aT, bT, players));
  }

  // Per-roster totals for this week (ignoring byes).
  const playing = matchups.filter((m) => teamById.has(m.roster_id));
  const sortedByPoints = [...playing].sort((a, b) => b.points - a.points);
  const highScorer = sortedByPoints[0]
    ? {
        manager: teamById.get(sortedByPoints[0].roster_id)!.manager,
        points: sortedByPoints[0].points,
      }
    : null;
  const lowScorer = sortedByPoints.at(-1)
    ? {
        manager: teamById.get(sortedByPoints.at(-1)!.roster_id)!.manager,
        points: sortedByPoints.at(-1)!.points,
      }
    : null;

  const byMargin = [...mx].sort((a, b) => b.margin - a.margin);
  const blowout = byMargin[0]
    ? (() => {
        const m = byMargin[0];
        return {
          home: m.home.manager,
          away: m.away.manager,
          margin: m.margin,
          winner: m.winner === "home" ? m.home.manager : m.away.manager,
          loser: m.winner === "home" ? m.away.manager : m.home.manager,
        };
      })()
    : null;
  const byCloseness = [...mx].sort((a, b) => a.margin - b.margin);
  const nailbiter = byCloseness[0]
    ? (() => {
        const m = byCloseness[0];
        return {
          home: m.home.manager,
          away: m.away.manager,
          margin: m.margin,
          winner: m.winner === "home" ? m.home.manager : m.away.manager,
          loser: m.winner === "home" ? m.away.manager : m.home.manager,
        };
      })()
    : null;

  // High-scoring loser: lost but had more points than the median.
  const avgWinner =
    mx.reduce(
      (acc, m) =>
        acc + (m.winner === "home" ? m.home.points : m.away.points),
      0,
    ) / Math.max(mx.length, 1);
  let highScoringLoser: WeekNarrative["highScoringLoser"] = null;
  for (const m of mx) {
    const loser = m.winner === "home" ? m.away : m.home;
    if (loser.points > avgWinner) {
      if (!highScoringLoser || loser.points > highScoringLoser.points) {
        highScoringLoser = { manager: loser.manager, points: loser.points };
      }
    }
  }

  // Bench regrets: highest-scoring non-starters. Requires players_points.
  const benchRegrets: WeekNarrative["benchRegrets"] = [];
  for (const m of matchups) {
    const t = teamById.get(m.roster_id);
    if (!t) continue;
    if (!m.players || !m.starters || !m.players_points) continue;
    const starters = new Set(m.starters);
    let benchTop = 0;
    for (const pid of m.players) {
      if (starters.has(pid)) continue;
      const pts = m.players_points[pid] ?? 0;
      if (pts > benchTop) benchTop = pts;
    }
    if (benchTop >= 20) {
      benchRegrets.push({
        manager: t.manager,
        benchedPoints: benchTop,
        totalMissed: benchTop,
      });
    }
  }
  benchRegrets.sort((a, b) => b.benchedPoints - a.benchedPoints);

  return {
    weekNumber,
    matchups: mx,
    byeRosterIds: byes,
    highScorer,
    lowScorer,
    blowout,
    nailbiter,
    highScoringLoser,
    benchRegrets: benchRegrets.slice(0, 3),
  };
}

/**
 * Compute a streak (win or loss) for each team from the newest-first
 * chronological list of prior weeks' matchup_data.
 */
export function computeStreaks(
  snapshots: TeamSnapshot[],
  weekHistory: Array<{
    week: number;
    matchups: WeekNarrative["matchups"];
  }>,
): StreakSummary[] {
  const out: StreakSummary[] = [];
  // Sort newest → oldest
  const sorted = [...weekHistory].sort((a, b) => b.week - a.week);
  for (const s of snapshots) {
    let length = 0;
    let kind: "win" | "loss" | null = null;
    for (const w of sorted) {
      const m = w.matchups.find(
        (x) => x.home.manager === s.manager || x.away.manager === s.manager,
      );
      if (!m) break;
      const isHome = m.home.manager === s.manager;
      const won =
        (isHome && m.winner === "home") || (!isHome && m.winner === "away");
      if (kind === null) {
        kind = won ? "win" : "loss";
        length = 1;
      } else if ((won ? "win" : "loss") === kind) {
        length += 1;
      } else {
        break;
      }
    }
    if (kind && length >= 2) {
      out.push({ manager: s.manager, type: kind, length });
    }
  }
  return out.sort((a, b) => b.length - a.length);
}

export function computeRivalries(
  snapshots: TeamSnapshot[],
  weekHistory: Array<{
    week: number;
    matchups: WeekNarrative["matchups"];
  }>,
): RivalrySummary[] {
  const tally = new Map<string, RivalrySummary>();
  for (const w of weekHistory) {
    for (const m of w.matchups) {
      const [a, b] = [m.home.manager, m.away.manager].sort();
      const key = `${a}|${b}`;
      if (!tally.has(key)) {
        tally.set(key, { a, b, aWins: 0, bWins: 0 });
      }
      const r = tally.get(key)!;
      const winnerManager =
        m.winner === "home" ? m.home.manager : m.away.manager;
      if (winnerManager === r.a) r.aWins += 1;
      else r.bWins += 1;
      r.lastMeeting = {
        winner: winnerManager,
        margin: m.margin,
        week: w.week,
      };
    }
  }
  return [...tally.values()]
    .filter((r) => r.aWins + r.bWins >= 2)
    .sort(
      (x, y) =>
        Math.min(x.aWins, x.bWins) - Math.min(y.aWins, y.bWins) ||
        y.aWins + y.bWins - (x.aWins + x.bWins),
    );
}

/**
 * Per-manager total value for a trade. Supports two valuation signals:
 *   - `recentStatsByWeek` → sum of last-N PPR per manager's haul (good for
 *     redraft, which lives on current-season production)
 *   - `marketValuesByPlayer` → pre-computed dynasty/keeper market values
 *     (e.g., from FantasyCalc), keyed by sleeper player_id, 0-100 scale
 * Market values take precedence when both are supplied.
 */
function valueTrade(
  adds: Record<string, number>,
  managerByRoster: Map<number, string>,
  opts: {
    recentStatsByWeek?: Array<Record<string, { pts_ppr?: number }>>;
    marketValuesByPlayer?: Record<string, number>;
  },
): {
  recentValueByManager: Record<string, number>;
  verdict: "lopsided" | "fair" | "wait_and_see";
} | null {
  const useMarket =
    !!opts.marketValuesByPlayer &&
    Object.keys(opts.marketValuesByPlayer).length > 0;
  const recent = opts.recentStatsByWeek ?? [];
  if (!useMarket && recent.length === 0) return null;

  const totals: Record<string, number> = {};
  for (const [pid, rid] of Object.entries(adds)) {
    const mgr = managerByRoster.get(rid);
    if (!mgr) continue;
    let contribution = 0;
    if (useMarket) {
      contribution = opts.marketValuesByPlayer?.[pid] ?? 0;
    } else {
      for (const week of recent) contribution += week[pid]?.pts_ppr ?? 0;
    }
    totals[mgr] = (totals[mgr] ?? 0) + contribution;
  }
  const values = Object.values(totals);
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  if (max === 0) return { recentValueByManager: totals, verdict: "wait_and_see" };
  const ratio = max / Math.max(min, 0.1);
  const verdict: "lopsided" | "fair" | "wait_and_see" =
    ratio >= 2 ? "lopsided" : ratio <= 1.3 ? "fair" : "wait_and_see";
  return { recentValueByManager: totals, verdict };
}

export function summarizeTransactions(
  txns: SleeperTransaction[],
  rosters: SleeperRoster[],
  users: SleeperLeagueUser[],
  players: Record<string, SleeperPlayer>,
  recentStatsByWeek: Array<Record<string, { pts_ppr?: number }>> = [],
  marketValuesByPlayer?: Record<string, number>,
): TransactionsSummary {
  const managerByRoster = new Map<number, string>();
  const byOwner = new Map(users.map((u) => [u.user_id, u]));
  for (const r of rosters) {
    managerByRoster.set(r.roster_id, byOwner.get(r.owner_id)?.display_name ?? "?");
  }

  const waivers: TransactionsSummary["waivers"] = [];
  const drops: TransactionsSummary["drops"] = [];
  const trades: TradeSummary[] = [];

  const playerName = (pid: string) => {
    const p = players[pid];
    if (!p) return pid;
    return p.full_name ?? `${p.first_name} ${p.last_name}`;
  };

  for (const t of txns) {
    if (t.status !== "complete") continue;
    if (t.type === "trade") {
      const byManager: Record<string, string[]> = {};
      for (const rid of t.roster_ids ?? []) {
        byManager[managerByRoster.get(rid) ?? "?"] = [];
      }
      for (const [pid, rid] of Object.entries(t.adds ?? {})) {
        const mgr = managerByRoster.get(rid);
        if (mgr) byManager[mgr].push(playerName(pid));
      }
      const valued = valueTrade(t.adds ?? {}, managerByRoster, {
        recentStatsByWeek,
        marketValuesByPlayer,
      });
      trades.push({
        rosterIds: t.roster_ids ?? [],
        managers: Object.keys(byManager),
        playersByManager: byManager,
        ...(valued ?? {}),
      });
    } else {
      // waiver or free agent
      for (const [pid, rid] of Object.entries(t.adds ?? {})) {
        const mgr = managerByRoster.get(rid);
        if (!mgr) continue;
        waivers.push({
          manager: mgr,
          player: playerName(pid),
          bid: t.settings?.waiver_bid,
        });
      }
      for (const [pid, rid] of Object.entries(t.drops ?? {})) {
        const mgr = managerByRoster.get(rid);
        if (!mgr) continue;
        drops.push({ manager: mgr, player: playerName(pid) });
      }
    }
  }

  const topFaab = waivers
    .filter((w) => typeof w.bid === "number")
    .sort((a, b) => (b.bid ?? 0) - (a.bid ?? 0))[0];

  return {
    waivers,
    drops,
    trades,
    topFaabSpend: topFaab
      ? { manager: topFaab.manager, amount: topFaab.bid ?? 0 }
      : null,
  };
}
