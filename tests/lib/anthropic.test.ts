import { describe, it, expect } from "vitest";
import { stripSubject, markdownToHtml } from "@/lib/anthropic";

describe("stripSubject", () => {
  it("extracts subject line when prefixed", () => {
    const { subject, body } = stripSubject(
      "Subject: Week 10 lineup moves\n\n## Intro\nHello there.",
    );
    expect(subject).toBe("Week 10 lineup moves");
    expect(body).toContain("## Intro");
    expect(body).not.toMatch(/^Subject:/);
  });

  it("falls back to first line if no Subject: prefix", () => {
    const { subject, body } = stripSubject("Just a plain first line\nBody here.");
    expect(subject).toBe("Just a plain first line");
    expect(body).toContain("Just a plain first line");
  });

  it("truncates fallback subject at 120 chars", () => {
    const long = "x".repeat(200);
    const { subject } = stripSubject(long);
    expect(subject.length).toBe(120);
  });
});

describe("markdownToHtml", () => {
  it("renders h1/h2/h3", () => {
    const html = markdownToHtml("# One\n## Two\n### Three");
    expect(html).toContain("<h1>One</h1>");
    expect(html).toContain("<h2>Two</h2>");
    expect(html).toContain("<h3>Three</h3>");
  });

  it("wraps plain lines in <p>", () => {
    expect(markdownToHtml("hello\n\nworld")).toMatch(
      /<p>hello<\/p>\s*<p>world<\/p>/,
    );
  });

  it("converts **bold** to <strong>", () => {
    const html = markdownToHtml("This is **urgent** news.");
    expect(html).toContain("<strong>urgent</strong>");
  });

  it("builds lists from hyphen bullets", () => {
    const html = markdownToHtml("- one\n- two\n- three");
    expect(html).toContain("<ul>");
    expect(html).toContain("<li>one</li>");
    expect(html).toContain("<li>three</li>");
    expect(html).toContain("</ul>");
  });

  it("closes list before a heading", () => {
    const html = markdownToHtml("- one\n- two\n## Next section");
    const ulClose = html.indexOf("</ul>");
    const h2 = html.indexOf("<h2>");
    expect(ulClose).toBeGreaterThan(-1);
    expect(h2).toBeGreaterThan(ulClose);
  });

  it("handles bold inside list items", () => {
    const html = markdownToHtml("- **Action:** start him\n- wait on waivers");
    expect(html).toContain("<li><strong>Action:</strong> start him</li>");
  });
});
