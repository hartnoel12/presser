import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BillingClient } from "@/app/(dashboard)/billing/BillingClient";

describe("<BillingClient />", () => {
  const originalLocation = window.location;
  beforeEach(() => {
    // jsdom: make window.location mutable
    Object.defineProperty(window, "location", {
      writable: true,
      value: { ...originalLocation, href: "http://localhost/" },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("marks current plan as disabled Current", () => {
    render(
      <BillingClient
        currentPlan="starter"
        hasCustomer={true}
        nextBillingDate="Jan 1, 2026"
      />,
    );
    expect(screen.getAllByText(/current plan/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Jan 1, 2026/)).toBeInTheDocument();
  });

  it("only shows Manage billing when customer exists and not free", () => {
    const { rerender } = render(
      <BillingClient
        currentPlan="free"
        hasCustomer={false}
        nextBillingDate={null}
      />,
    );
    expect(screen.queryByText(/manage billing/i)).not.toBeInTheDocument();

    rerender(
      <BillingClient
        currentPlan="pro"
        hasCustomer={true}
        nextBillingDate={null}
      />,
    );
    expect(screen.getByRole("button", { name: /manage billing/i })).toBeInTheDocument();
  });

  it("POSTs to checkout and redirects on upgrade", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ url: "https://stripe.test/pay" }), {
        status: 200,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <BillingClient
        currentPlan="free"
        hasCustomer={false}
        nextBillingDate={null}
      />,
    );
    await userEvent.click(
      screen.getAllByRole("button", { name: /upgrade/i })[0],
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/stripe/checkout",
      expect.objectContaining({ method: "POST" }),
    );
    expect(window.location.href).toBe("https://stripe.test/pay");
  });

  it("shows an error if checkout fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ error: "Invalid plan" }), {
          status: 400,
        }),
      ),
    );
    render(
      <BillingClient
        currentPlan="free"
        hasCustomer={false}
        nextBillingDate={null}
      />,
    );
    await userEvent.click(
      screen.getAllByRole("button", { name: /upgrade/i })[0],
    );
    expect(await screen.findByText(/Invalid plan/i)).toBeInTheDocument();
  });
});
