import { describe, it, expect } from "vitest";
import { wrapEmail } from "@/lib/email-template";

describe("wrapEmail", () => {
  it("includes the masthead and subject in title", () => {
    const html = wrapEmail({ subject: "Daily Briefing", bodyHtml: "<p>hi</p>" });
    expect(html).toContain("<title>Daily Briefing</title>");
    expect(html).toContain("THE PRESSER");
    expect(html).toContain("<p>hi</p>");
  });

  it("escapes HTML in the subject to prevent injection", () => {
    const html = wrapEmail({
      subject: `<script>alert("xss")</script>`,
      bodyHtml: "<p>body</p>",
    });
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
  });

  it("includes unsubscribe link when provided", () => {
    const html = wrapEmail({
      subject: "x",
      bodyHtml: "<p>body</p>",
      unsubscribeUrl: "https://thepresser.app/unsub?t=abc",
    });
    expect(html).toContain('href="https://thepresser.app/unsub?t=abc"');
  });

  it("omits unsubscribe link when absent", () => {
    const html = wrapEmail({ subject: "x", bodyHtml: "<p>body</p>" });
    expect(html).not.toContain("Unsubscribe");
  });

  it("body HTML is injected raw (not escaped)", () => {
    const html = wrapEmail({
      subject: "x",
      bodyHtml: "<h2>Week 10</h2><p>text</p>",
    });
    expect(html).toContain("<h2>Week 10</h2>");
  });
});
