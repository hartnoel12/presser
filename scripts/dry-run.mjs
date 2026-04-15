#!/usr/bin/env node
// Dry-run helper for The Presser crons.
//
// Usage:
//   node scripts/dry-run.mjs league-letter [--league=UUID] [--skip-ai]
//                                          [--nfl-week=N] [--nfl-season-type=regular|post|pre]
//                                          [--mode=preview|regular|final_recap]
//   node scripts/dry-run.mjs personal-pulse [--user=UUID] [--skip-ai]
//   node scripts/dry-run.mjs ingest-news
//
// Dry-runs ALWAYS bypass the offseason guard, so you can preview content
// year-round. Use --nfl-week / --nfl-season-type to simulate a specific
// moment in the calendar (default: week 2 regular). --mode is a shortcut
// that sets nfl-week for you: preview→1, regular→2, final_recap→18.
//
// Reads CRON_SECRET from .env / .env.local automatically. Saves each rendered
// HTML body to /tmp/presser-dry-<timestamp>-<n>.html so you can open it in a
// browser. No emails sent, no newsletter rows inserted.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { argv, exit } from "node:process";

function loadDotenv() {
  const files = [".env.local", ".env"];
  for (const f of files) {
    if (!existsSync(f)) continue;
    const raw = readFileSync(f, "utf8");
    for (const line of raw.split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      const [, k, vRaw] = m;
      if (process.env[k]) continue; // don't override real env
      let v = vRaw;
      if (
        (v.startsWith('"') && v.endsWith('"')) ||
        (v.startsWith("'") && v.endsWith("'"))
      ) {
        v = v.slice(1, -1);
      }
      process.env[k] = v;
    }
  }
}

function parseArgs(args) {
  const out = { flags: {}, positional: [] };
  for (const a of args) {
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=");
      out.flags[k] = v ?? "1";
    } else {
      out.positional.push(a);
    }
  }
  return out;
}

async function main() {
  loadDotenv();
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("✗ CRON_SECRET not set in .env or .env.local");
    exit(1);
  }

  const base = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const { positional, flags } = parseArgs(argv.slice(2));
  const target = positional[0];

  if (!target) {
    console.error(
      "Usage: node scripts/dry-run.mjs <league-letter|personal-pulse|ingest-news>",
    );
    console.error(
      "  league-letter: [--league=UUID] [--skip-ai] [--mode=preview|regular|final_recap]",
    );
    console.error(
      "                 [--nfl-week=N] [--nfl-season-type=regular|post|pre]",
    );
    console.error("  personal-pulse: [--user=UUID] [--skip-ai]");
    exit(1);
  }

  const params = new URLSearchParams();
  if (target === "ingest-news") {
    // ingest-news doesn't send email — just hit it.
  } else {
    params.set("dry", "1");
    if (flags["skip-ai"]) params.set("skip_ai", "1");
    if (target === "league-letter" && flags.league) {
      params.set("league_id", flags.league);
    }
    if (target === "personal-pulse" && flags.user) {
      params.set("user_id", flags.user);
    }

    // Mode shortcut: translates into nfl-week for the server's letter-mode
    // decision (preview=week1, regular=week2, final_recap=week18).
    if (target === "league-letter" && flags.mode) {
      const modeMap = { preview: 1, regular: 2, final_recap: 18 };
      const wk = modeMap[flags.mode];
      if (wk) {
        params.set("nfl_week", String(wk));
        params.set("nfl_season_type", "regular");
      }
    }
    if (flags["nfl-week"]) params.set("nfl_week", flags["nfl-week"]);
    if (flags["nfl-season-type"])
      params.set("nfl_season_type", flags["nfl-season-type"]);
  }

  const url = `${base}/api/cron/${target}${params.toString() ? "?" + params : ""}`;
  console.log(`→ ${url}`);
  const start = Date.now();
  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` },
    });
  } catch (err) {
    console.error(
      `✗ Request failed (is dev server running?): ${err.message}`,
    );
    exit(1);
  }
  const elapsed = Date.now() - start;

  const body = await res.text();
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    console.error(`✗ ${res.status} (non-JSON):\n${body.slice(0, 500)}`);
    exit(1);
  }

  if (!res.ok) {
    console.error(`✗ ${res.status}:`, data);
    exit(1);
  }

  console.log(`✓ ${res.status} in ${elapsed}ms`);

  const previews = data.dryPreviews ?? [];
  if (previews.length === 0) {
    console.log("No previews produced:", JSON.stringify(data, null, 2));
    return;
  }

  const ts = Date.now();
  previews.forEach((p, i) => {
    const label = p.league || p.to || `#${i + 1}`;
    console.log(
      `\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n${label}`,
    );
    if (p.contextOnly) {
      console.log("(--skip-ai) Context preview:");
      console.log(JSON.stringify(p.contextPreview, null, 2).slice(0, 2000));
      return;
    }
    console.log(`Subject: ${p.subject}`);
    if (p.recipients) {
      console.log(
        `Would-send to: ${p.recipients.users.length} users, ${p.recipients.invites.length} invites`,
      );
      if (p.recipients.users.length)
        console.log("  users:  " + p.recipients.users.join(", "));
      if (p.recipients.invites.length)
        console.log("  invite: " + p.recipients.invites.join(", "));
    }
    if (p.html) {
      const file = join(tmpdir(), `presser-dry-${ts}-${i + 1}.html`);
      writeFileSync(file, p.html);
      console.log(`HTML → ${file}`);
      console.log(
        `Open: open "${file}"   (macOS)  |  xdg-open "${file}"  (linux)`,
      );
    }
    if (p.text) {
      const excerpt = p.text.split("\n").slice(0, 15).join("\n");
      console.log("\nText preview:\n" + excerpt);
    }
  });
}

main().catch((err) => {
  console.error(err);
  exit(1);
});
