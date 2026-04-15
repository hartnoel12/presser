import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";

describe("<Button />", () => {
  it("renders children and handles clicks", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Start free</Button>);
    await userEvent.click(screen.getByRole("button", { name: /start free/i }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("applies variant styles", () => {
    render(<Button variant="destructive">Delete</Button>);
    const btn = screen.getByRole("button");
    expect(btn.className).toMatch(/bg-destructive/);
  });

  it("respects disabled state", async () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Nope
      </Button>,
    );
    await userEvent.click(screen.getByRole("button"));
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe("<Badge />", () => {
  it("renders text content", () => {
    render(<Badge variant="pro">Pro</Badge>);
    expect(screen.getByText("Pro")).toBeInTheDocument();
  });

  it("applies variant-specific class", () => {
    const { container } = render(<Badge variant="accent">Accent</Badge>);
    expect(container.firstChild).toHaveClass("bg-accent/15");
  });
});

describe("<Switch />", () => {
  it("reflects checked state via aria-checked", () => {
    render(<Switch checked={true} onCheckedChange={() => {}} />);
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "true");
  });

  it("fires onCheckedChange with inverted value on click", async () => {
    const fn = vi.fn();
    render(<Switch checked={false} onCheckedChange={fn} />);
    await userEvent.click(screen.getByRole("switch"));
    expect(fn).toHaveBeenCalledWith(true);
  });

  it("does not fire when disabled", async () => {
    const fn = vi.fn();
    render(<Switch checked={false} disabled onCheckedChange={fn} />);
    await userEvent.click(screen.getByRole("switch"));
    expect(fn).not.toHaveBeenCalled();
  });
});

describe("<Input />", () => {
  it("accepts typed text", async () => {
    render(<Input placeholder="email" />);
    const input = screen.getByPlaceholderText("email");
    await userEvent.type(input, "mike@presser.app");
    expect(input).toHaveValue("mike@presser.app");
  });
});
