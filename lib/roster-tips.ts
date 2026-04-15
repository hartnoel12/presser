import type { SleeperPlayer } from "@/types";

export type PlayerRef = {
  pid: string;
  name: string;
  position: string | null;
  team: string | null;
  projected: number;
  injuryStatus?: string | null;
};

export type RosterTip =
  | {
      kind: "injured_starter";
      starter: PlayerRef;
      replacement?: PlayerRef;
    }
  | {
      kind: "suboptimal_start";
      starter: PlayerRef;
      replacement: PlayerRef;
      deltaProjPts: number;
    };

const INJURY_RED_FLAGS = new Set([
  "Out",
  "IR",
  "Doubtful",
  "PUP",
  "Suspended",
  "Sus",
]);

// Positions that qualify for FLEX (standard Sleeper convention).
const FLEX_ELIGIBLE = new Set(["RB", "WR", "TE"]);
const SUPER_FLEX_ELIGIBLE = new Set(["QB", "RB", "WR", "TE"]);

function buildRef(
  pid: string,
  players: Record<string, SleeperPlayer>,
  projByPid: Record<string, number>,
): PlayerRef | null {
  const p = players[pid];
  if (!p) return null;
  return {
    pid,
    name: p.full_name ?? `${p.first_name} ${p.last_name}`,
    position: p.position,
    team: p.team,
    projected: projByPid[pid] ?? 0,
    injuryStatus: p.injury_status ?? null,
  };
}

function eligibleForSlot(
  slot: string,
  playerPosition: string | null,
): boolean {
  if (!playerPosition) return false;
  if (slot === playerPosition) return true;
  if (slot === "FLEX" || slot === "WRRB_FLEX" || slot === "REC_FLEX") {
    return FLEX_ELIGIBLE.has(playerPosition);
  }
  if (slot === "SUPER_FLEX" || slot === "OP") {
    return SUPER_FLEX_ELIGIBLE.has(playerPosition);
  }
  return false;
}

/**
 * Compute roster tips for a single team's lineup:
 *   - `injured_starter`: any starter flagged Out/IR/Doubtful/PUP/Sus. Suggests
 *     the highest-projected healthy bench player at a compatible position.
 *   - `suboptimal_start`: for each starter slot, if a healthy bench player
 *     eligible for that slot projects > 3 pts higher, flag it. Caps at 3
 *     total tips per team so the block stays skimmable.
 *
 * `lineupSlots` is the full starter slot list from `league.roster_positions`
 * filtered to non-bench slots. Used to match bench candidates via FLEX/SFLX.
 */
export function computeRosterTips(params: {
  starters: string[];
  bench: string[];
  lineupSlots: string[];
  players: Record<string, SleeperPlayer>;
  projByPid: Record<string, number>;
}): RosterTip[] {
  const { starters, bench, players, projByPid } = params;
  const slots = (params.lineupSlots ?? []).filter(
    (s) => s !== "BN" && s !== "IR" && s !== "TAXI",
  );

  const starterRefs = starters
    .map((pid) => buildRef(pid, players, projByPid))
    .filter((r): r is PlayerRef => !!r);
  const benchRefs = bench
    .map((pid) => buildRef(pid, players, projByPid))
    .filter((r): r is PlayerRef => !!r);

  // Pair each starter with the slot it's filling. When starters.length ===
  // slots.length, align by index (Sleeper matchups carry starters in slot
  // order). Otherwise fall back to the player's own position as the slot.
  const aligned = starterRefs.map((r, i) => ({
    ref: r,
    slot: slots[i] ?? r.position ?? "FLEX",
  }));

  const tips: RosterTip[] = [];
  const usedBench = new Set<string>();

  // Pass 1: injured starters.
  for (const { ref, slot } of aligned) {
    if (!ref.injuryStatus || !INJURY_RED_FLAGS.has(ref.injuryStatus)) continue;
    const candidate = benchRefs
      .filter(
        (b) =>
          !usedBench.has(b.pid) &&
          (!b.injuryStatus || !INJURY_RED_FLAGS.has(b.injuryStatus)) &&
          eligibleForSlot(slot, b.position),
      )
      .sort((a, b) => b.projected - a.projected)[0];
    if (candidate) usedBench.add(candidate.pid);
    tips.push({ kind: "injured_starter", starter: ref, replacement: candidate });
  }

  // Pass 2: suboptimal starters (skip ones we already flagged as injured).
  const injuredStarters = new Set(
    tips
      .filter((t) => t.kind === "injured_starter")
      .map((t) => (t as Extract<RosterTip, { kind: "injured_starter" }>).starter.pid),
  );

  const swaps: Array<{
    starter: PlayerRef;
    replacement: PlayerRef;
    deltaProjPts: number;
  }> = [];
  for (const { ref, slot } of aligned) {
    if (injuredStarters.has(ref.pid)) continue;
    const candidate = benchRefs
      .filter(
        (b) =>
          !usedBench.has(b.pid) &&
          (!b.injuryStatus || !INJURY_RED_FLAGS.has(b.injuryStatus)) &&
          eligibleForSlot(slot, b.position),
      )
      .sort((a, b) => b.projected - a.projected)[0];
    if (!candidate) continue;
    const delta = candidate.projected - ref.projected;
    if (delta > 3) {
      swaps.push({ starter: ref, replacement: candidate, deltaProjPts: delta });
    }
  }
  swaps.sort((a, b) => b.deltaProjPts - a.deltaProjPts);
  for (const s of swaps) {
    if (tips.length >= 3) break;
    usedBench.add(s.replacement.pid);
    tips.push({ kind: "suboptimal_start", ...s });
  }

  return tips;
}
