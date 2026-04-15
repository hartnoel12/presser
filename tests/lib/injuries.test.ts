import { describe, it, expect } from "vitest";
import { detectInjuries, tallyInjuryToll } from "@/lib/league-analytics";

const users = [
  { user_id: "u1", display_name: "Alex" },
  { user_id: "u2", display_name: "Maria" },
];

const players = {
  cmc: {
    first_name: "Christian",
    last_name: "McCaffrey",
    full_name: "Christian McCaffrey",
    position: "RB",
    team: "SF",
    injury_status: "IR",
  },
  bijan: {
    first_name: "Bijan",
    last_name: "Robinson",
    full_name: "Bijan Robinson",
    position: "RB",
    team: "ATL",
    injury_status: "Questionable",
  },
  puka: {
    first_name: "Puka",
    last_name: "Nacua",
    full_name: "Puka Nacua",
    position: "WR",
    team: "LAR",
    injury_status: null,
  },
  scrub: {
    first_name: "Random",
    last_name: "Backup",
    position: "WR",
    team: "DET",
    injury_status: "Questionable",
  },
};

describe("detectInjuries", () => {
  it("flags only players with active injury status", () => {
    const out = detectInjuries(
      [
        {
          owner_id: "u1",
          starters: ["cmc", "bijan", "puka"],
          players: ["cmc", "bijan", "puka"],
        },
      ],
      users,
      players,
    );
    const names = out.map((o) => o.player);
    expect(names).toContain("Christian McCaffrey");
    expect(names).toContain("Bijan Robinson");
    expect(names).not.toContain("Puka Nacua");
  });

  it("orders by severity (IR > Questionable)", () => {
    const out = detectInjuries(
      [
        {
          owner_id: "u1",
          starters: ["bijan", "cmc"],
          players: ["bijan", "cmc"],
        },
      ],
      users,
      players,
    );
    expect(out[0].player).toBe("Christian McCaffrey");
    expect(out[1].player).toBe("Bijan Robinson");
  });

  it("attaches recent news headline when player matches", () => {
    const out = detectInjuries(
      [
        {
          owner_id: "u1",
          starters: ["cmc"],
          players: ["cmc"],
        },
      ],
      users,
      players,
      { "christian mccaffrey": "McCaffrey (SF) - moved to IR" },
    );
    expect(out[0].recentNews).toContain("moved to IR");
  });

  it("uses owner→manager mapping correctly", () => {
    const out = detectInjuries(
      [
        {
          owner_id: "u2",
          starters: ["cmc"],
          players: ["cmc"],
        },
      ],
      users,
      players,
    );
    expect(out[0].manager).toBe("Maria");
  });

  it("falls back to all players if starters list is empty", () => {
    const out = detectInjuries(
      [{ owner_id: "u1", starters: [], players: ["cmc"] }],
      users,
      players,
    );
    expect(out).toHaveLength(1);
  });
});

describe("tallyInjuryToll", () => {
  it("sums Out/IR/Doubtful starter slots across weeks per manager", () => {
    const weekStarters = [
      { rosterOwner: "u1", starterIds: ["cmc", "bijan"] },
      { rosterOwner: "u1", starterIds: ["cmc", "puka"] },
      { rosterOwner: "u2", starterIds: ["scrub"] },
    ];
    const out = tallyInjuryToll(weekStarters, users, players);
    // u1: cmc IR (week1) + cmc IR (week2) = 2; Bijan/Puka don't qualify (Q/null)
    const alex = out.find((t) => t.manager === "Alex")!;
    expect(alex.starterWeeksMissed).toBe(2);
    // u2: scrub is Questionable — does not count toward toll
    const maria = out.find((t) => t.manager === "Maria");
    expect(maria?.starterWeeksMissed ?? 0).toBe(0);
  });

  it("sorts by toll descending", () => {
    const weekStarters = [
      { rosterOwner: "u1", starterIds: ["cmc"] },
      { rosterOwner: "u2", starterIds: [] },
    ];
    const out = tallyInjuryToll(weekStarters, users, players);
    expect(out[0].manager).toBe("Alex");
  });
});
