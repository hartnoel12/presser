import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const { mockAddFantasy, mockAddNfl, mockSleeperConnections } = vi.hoisted(() => ({
  mockAddFantasy: vi.fn().mockResolvedValue(undefined),
  mockAddNfl: vi.fn().mockResolvedValue(undefined),
  mockSleeperConnections: vi.fn(),
}));

vi.mock("@/app/(dashboard)/dashboard/actions", () => ({
  addFantasyLeague: mockAddFantasy,
  addNflTeam: mockAddNfl,
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: (table: string) => {
      if (table === "sleeper_connections") {
        return {
          select: () => ({
            maybeSingle: () =>
              Promise.resolve({
                data: mockSleeperConnections(),
                error: null,
              }),
          }),
        };
      }
      return {};
    },
  }),
}));

import { AddLeagueModal } from "@/components/league/AddLeagueModal";

describe("<AddLeagueModal />", () => {
  beforeEach(() => {
    mockAddFantasy.mockClear();
    mockAddNfl.mockClear();
    mockSleeperConnections.mockReturnValue(null);
    // @ts-expect-error - jsdom fetch stub
    global.fetch = vi.fn(async () => new Response("[]", { status: 200 }));
  });

  it("is hidden when open=false", () => {
    render(
      <AddLeagueModal
        open={false}
        onClose={() => {}}
        planTier="pro"
        leagueCount={0}
      />,
    );
    expect(screen.queryByText("Add coverage")).not.toBeInTheDocument();
  });

  it("shows an upgrade message when at plan limit", () => {
    render(
      <AddLeagueModal
        open={true}
        onClose={() => {}}
        planTier="free"
        leagueCount={1}
      />,
    );
    expect(screen.getByText(/at the limit/i)).toBeInTheDocument();
    expect(screen.getByText(/upgrade your plan/i)).toBeInTheDocument();
  });

  it("allows switching to NFL team tab and adding a team", async () => {
    render(
      <AddLeagueModal
        open={true}
        onClose={() => {}}
        planTier="pro"
        leagueCount={0}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /nfl team/i }));
    await userEvent.click(
      screen.getByRole("button", { name: /Patriots/i }),
    );
    expect(mockAddNfl).toHaveBeenCalledWith("NE", "New England Patriots");
  });

  it("displays usage count against plan limit", () => {
    render(
      <AddLeagueModal
        open={true}
        onClose={() => {}}
        planTier="starter"
        leagueCount={2}
      />,
    );
    expect(screen.getByText(/2 \/ 3 used on starter/i)).toBeInTheDocument();
  });
});
