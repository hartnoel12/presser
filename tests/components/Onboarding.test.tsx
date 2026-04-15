import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StepOne } from "@/components/onboarding/StepOne";
import { StepThree } from "@/components/onboarding/StepThree";

describe("<StepOne />", () => {
  const baseProps = {
    followFantasy: true,
    setFollowFantasy: vi.fn(),
    followTeams: false,
    setFollowTeams: vi.fn(),
    sleeper: null,
    setSleeper: vi.fn(),
    espn: null,
    setEspn: vi.fn(),
    selectedTeams: [],
    setSelectedTeams: vi.fn(),
  };

  afterEach(() => vi.unstubAllGlobals());

  it("renders both path cards", () => {
    render(<StepOne {...baseProps} />);
    expect(screen.getByText("Fantasy Leagues")).toBeInTheDocument();
    expect(screen.getByText("My NFL Teams")).toBeInTheDocument();
  });

  it("shows the NFL team grid when teams mode is on", () => {
    render(<StepOne {...baseProps} followTeams={true} />);
    expect(screen.getByText("Patriots")).toBeInTheDocument();
    expect(screen.getByText("Cowboys")).toBeInTheDocument();
  });

  it("toggling an NFL team calls setSelectedTeams", async () => {
    const setSelectedTeams = vi.fn();
    render(
      <StepOne
        {...baseProps}
        followTeams={true}
        setSelectedTeams={setSelectedTeams}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /Patriots/ }));
    expect(setSelectedTeams).toHaveBeenCalledWith(["NE"]);
  });

  it("connect button calls /api/sleeper/connect and stores the result", async () => {
    const setSleeper = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            sleeper_user_id: "u1",
            sleeper_username: "mike",
            display_name: "Mike",
            avatar_url: null,
          }),
          { status: 200 },
        ),
      ),
    );
    render(<StepOne {...baseProps} setSleeper={setSleeper} />);
    await userEvent.type(
      screen.getByPlaceholderText(/your_sleeper_name/),
      "mike",
    );
    await userEvent.click(screen.getByRole("button", { name: /^Connect$/ }));
    expect(setSleeper).toHaveBeenCalledWith(
      expect.objectContaining({ sleeper_user_id: "u1" }),
    );
  });

  it("surfaces a connect error from the API", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ error: "Sleeper user not found" }), {
          status: 404,
        }),
      ),
    );
    render(<StepOne {...baseProps} />);
    await userEvent.type(
      screen.getByPlaceholderText(/your_sleeper_name/),
      "ghost",
    );
    await userEvent.click(screen.getByRole("button", { name: /^Connect$/ }));
    expect(
      await screen.findByText(/Sleeper user not found/i),
    ).toBeInTheDocument();
  });
});

describe("<StepThree />", () => {
  const baseProps = {
    email: "mike@test.com",
    setEmail: vi.fn(),
    phone: "",
    setPhone: vi.fn(),
    sendTime: "07:00",
    setSendTime: vi.fn(),
    timezone: "America/New_York",
    setTimezone: vi.fn(),
    smsEnabled: false,
    setSmsEnabled: vi.fn(),
    planTier: "free" as const,
  };

  beforeEach(() => {
    global.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    ) as unknown as typeof global.fetch;
  });

  it("disables phone field on free plan", () => {
    render(<StepThree {...baseProps} />);
    expect(screen.getByLabelText(/Phone/i)).toBeDisabled();
  });

  it("enables phone field on starter plan", () => {
    render(<StepThree {...baseProps} planTier="starter" />);
    expect(screen.getByLabelText(/Phone/i)).not.toBeDisabled();
  });

  it("sample send shows success message after 200", async () => {
    render(<StepThree {...baseProps} />);
    await userEvent.click(
      screen.getByRole("button", { name: /send me a sample digest/i }),
    );
    expect(await screen.findByText(/Sample sent/i)).toBeInTheDocument();
  });

  it("sample send shows error if API fails", async () => {
    global.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ error: "Email not configured" }), {
        status: 500,
      }),
    ) as unknown as typeof global.fetch;
    render(<StepThree {...baseProps} />);
    await userEvent.click(
      screen.getByRole("button", { name: /send me a sample digest/i }),
    );
    expect(
      await screen.findByText(/Email not configured/i),
    ).toBeInTheDocument();
  });
});
