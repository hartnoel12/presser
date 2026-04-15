import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FAQ } from "@/app/_landing/FAQ";

describe("<FAQ />", () => {
  it("hides answers by default", () => {
    render(<FAQ />);
    expect(
      screen.queryByText(/Rotowire player news RSS/i),
    ).not.toBeInTheDocument();
  });

  it("expands an answer when a question is clicked", async () => {
    render(<FAQ />);
    await userEvent.click(
      screen.getByRole("button", { name: /where does the news come from/i }),
    );
    expect(
      await screen.findByText(/Rotowire player news RSS/i),
    ).toBeInTheDocument();
  });

  it("collapses an answer on a second click", async () => {
    render(<FAQ />);
    const btn = screen.getByRole("button", {
      name: /can i cancel anytime/i,
    });
    await userEvent.click(btn);
    expect(screen.getByText(/cancel or downgrade/i)).toBeInTheDocument();
    await userEvent.click(btn);
    expect(screen.queryByText(/cancel or downgrade/i)).not.toBeInTheDocument();
  });
});
