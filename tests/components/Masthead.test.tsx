import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Masthead } from "@/components/layout/Masthead";

describe("<Masthead />", () => {
  it("renders the nameplate text", () => {
    render(<Masthead />);
    expect(screen.getByText("THE PRESSER")).toBeInTheDocument();
  });

  it("links to / by default", () => {
    render(<Masthead />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/");
  });

  it("renders without a link when href is null", () => {
    render(<Masthead href={null} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("THE PRESSER")).toBeInTheDocument();
  });

  it("applies size-specific tracking", () => {
    const { rerender } = render(<Masthead size="sm" />);
    expect(screen.getByText("THE PRESSER").className).toMatch(/tracking-/);
    rerender(<Masthead size="xl" />);
    expect(screen.getByText("THE PRESSER").className).toMatch(/text-5xl/);
  });
});
