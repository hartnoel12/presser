import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { League } from "@/types";

const { mockUpdate, mockRemove } = vi.hoisted(() => ({
  mockUpdate: vi.fn().mockResolvedValue(undefined),
  mockRemove: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/app/(dashboard)/dashboard/actions", () => ({
  updateLeagueToggles: mockUpdate,
  removeLeague: mockRemove,
}));

// Import after mock is registered.
import { LeagueCard } from "@/components/league/LeagueCard";

const fantasyLeague: League = {
  id: "l1",
  user_id: "u1",
  type: "fantasy",
  provider: "sleeper",
  provider_league_id: "sl1",
  sleeper_league_id: "sl1",
  nfl_team: null,
  league_name: "Gridiron Gauntlet",
  sport: "nfl",
  season: "2025",
  roster_ids: null,
  personal_pulse_enabled: true,
  league_letter_enabled: false,
  league_letter_tone: "funny_savage",
  manager_nicknames: null,
  is_active: true,
  created_at: new Date().toISOString(),
};

const realTeamLeague: League = {
  ...fantasyLeague,
  id: "l2",
  type: "real_team",
  provider_league_id: null,
  sleeper_league_id: null,
  nfl_team: "NE",
  league_name: "NE",
};

describe("<LeagueCard />", () => {
  beforeEach(() => {
    mockUpdate.mockClear();
    mockRemove.mockClear();
  });

  it("renders fantasy league name", () => {
    render(<LeagueCard league={fantasyLeague} planTier="free" />);
    expect(screen.getByText("Gridiron Gauntlet")).toBeInTheDocument();
    expect(screen.getByText("Fantasy")).toBeInTheDocument();
  });

  it("shows Pro lock on League Letter for free tier", () => {
    render(<LeagueCard league={fantasyLeague} planTier="free" />);
    expect(screen.getByText("Pro")).toBeInTheDocument();
  });

  it("does not show Pro lock on Pro tier", () => {
    render(<LeagueCard league={fantasyLeague} planTier="pro" />);
    expect(screen.queryByText("Pro")).not.toBeInTheDocument();
  });

  it("toggling Personal Pulse calls updateLeagueToggles", async () => {
    render(<LeagueCard league={fantasyLeague} planTier="pro" />);
    const switches = screen.getAllByRole("switch");
    await userEvent.click(switches[0]);
    expect(mockUpdate).toHaveBeenCalledWith("l1", {
      personal_pulse_enabled: false,
    });
  });

  it("delete flow requires confirmation", async () => {
    render(<LeagueCard league={fantasyLeague} planTier="pro" />);
    await userEvent.click(screen.getByRole("button", { name: /remove/i }));
    expect(screen.getByText("Delete?")).toBeInTheDocument();
    expect(mockRemove).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: /confirm/i }));
    expect(mockRemove).toHaveBeenCalledWith("l1");
  });

  it("real-team league hides League Letter row", () => {
    render(<LeagueCard league={realTeamLeague} planTier="pro" />);
    expect(screen.queryByText("League Letter")).not.toBeInTheDocument();
    expect(screen.getByText("NFL team")).toBeInTheDocument();
  });
});
