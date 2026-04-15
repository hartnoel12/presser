import type { LetterBlock } from "./letter-blocks";

const ACCENT = "#D4A843";
const FG = "#F5F0E8";
const MUTED = "#A39D94";
const BORDER = "#2A2A2A";

function esc(s: string | number | undefined | null): string {
  if (s === undefined || s === null) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmt(n: number): string {
  return (Math.round(n * 10) / 10).toFixed(1);
}

function score(home: string, hp: number, away: string, ap: number, winnerSide: "home" | "away") {
  const winnerName = winnerSide === "home" ? home : away;
  return `
    <table role="presentation" width="100%" style="border-collapse:collapse;margin:0 0 8px 0;">
      <tr>
        <td style="text-align:left;font-family:'Playfair Display',Georgia,serif;font-size:18px;font-weight:${winnerSide === "home" ? 700 : 400};color:${FG};">${esc(home)}</td>
        <td style="text-align:right;font-family:'Playfair Display',Georgia,serif;font-size:22px;font-weight:${winnerSide === "home" ? 700 : 400};color:${winnerSide === "home" ? ACCENT : FG};">${fmt(hp)}</td>
      </tr>
      <tr>
        <td style="text-align:left;font-family:'Playfair Display',Georgia,serif;font-size:18px;font-weight:${winnerSide === "away" ? 700 : 400};color:${FG};">${esc(away)}</td>
        <td style="text-align:right;font-family:'Playfair Display',Georgia,serif;font-size:22px;font-weight:${winnerSide === "away" ? 700 : 400};color:${winnerSide === "away" ? ACCENT : FG};">${fmt(ap)}</td>
      </tr>
    </table>
    <div style="font-size:11px;color:${MUTED};letter-spacing:0.12em;text-transform:uppercase;margin-bottom:8px;">
      ${esc(winnerName)} wins by ${fmt(Math.abs(hp - ap))}
    </div>
  `;
}

function block(content: string, opts: { accent?: boolean; tight?: boolean } = {}) {
  const border = opts.accent ? ACCENT : BORDER;
  return `<div style="border-left:3px solid ${border};padding:${opts.tight ? "10px 14px" : "16px 18px"};margin:0 0 16px 0;background:rgba(212,168,67,0.04);">${content}</div>`;
}

function sectionHeading(label: string): string {
  return `<div style="font-family:'Playfair Display',Georgia,serif;font-size:11px;letter-spacing:0.2em;color:${ACCENT};text-transform:uppercase;margin:24px 0 8px 0;border-bottom:1px solid ${BORDER};padding-bottom:4px;">${esc(label)}</div>`;
}

function renderBlock(b: LetterBlock): string {
  switch (b.type) {
    case "intro":
      return `<div style="font-size:16px;line-height:1.6;color:${FG};margin:0 0 16px 0;">${esc(b.body)}</div>`;

    case "recap_matchup": {
      let extras = "";
      if (b.decisivePlayer) {
        extras += `<div style="font-size:13px;color:${FG};margin-top:6px;"><span style="color:${ACCENT};font-weight:600;">Decisive:</span> ${esc(b.decisivePlayer.player)} (${fmt(b.decisivePlayer.points)}) — ${esc(b.decisivePlayer.manager)}'s starter who fell short of the margin.</div>`;
      }
      if (b.hero) {
        extras += `<div style="font-size:13px;color:${FG};margin-top:4px;"><span style="color:${ACCENT};font-weight:600;">Hero:</span> ${esc(b.hero.player)} (${fmt(b.hero.points)}) for ${esc(b.hero.manager)}.</div>`;
      }
      if (b.couldaWon) {
        extras += `<div style="font-size:13px;color:${FG};margin-top:4px;"><span style="color:${ACCENT};font-weight:600;">Coulda won:</span> ${esc(b.couldaWon.manager)} would've started ${esc(b.couldaWon.benchIn)} over ${esc(b.couldaWon.starterOut)} for +${fmt(b.couldaWon.pointsGained)}.</div>`;
      }
      return block(
        score(b.home.manager, b.home.points, b.away.manager, b.away.points, b.winner) +
          `<div style="font-size:14px;line-height:1.55;color:${FG};">${esc(b.narrative)}</div>` +
          extras,
      );
    }

    case "spotlight":
      return block(
        `<div style="font-family:'Playfair Display',Georgia,serif;font-size:18px;font-weight:700;color:${FG};margin:0 0 6px 0;">${esc(b.title)}</div>
         <div style="font-size:14px;line-height:1.6;color:${FG};">${esc(b.body)}</div>`,
        { accent: true },
      );

    case "power_rankings": {
      const rows = b.rows
        .map((r) => {
          // Hide stat pills that haven't been earned yet (preview / Week 1).
          const hasPpg = typeof r.pointsPerGame === "number" && r.pointsPerGame > 0;
          const hasLuck = typeof r.luck === "number" && Math.abs(r.luck) > 0.01;
          const luckBadge = hasLuck
            ? r.luck > 0.1
              ? `<span style="color:${ACCENT};font-size:10px;letter-spacing:0.1em;text-transform:uppercase;">FRAUD WATCH</span>`
              : r.luck < -0.1
                ? `<span style="color:${MUTED};font-size:10px;letter-spacing:0.1em;text-transform:uppercase;">UNLUCKY</span>`
                : ""
            : "";
          const statLine = hasPpg
            ? `${esc(r.record)} · ${fmt(r.pointsPerGame)} ppg`
            : esc(r.record);
          return `
            <tr>
              <td style="padding:8px 0;border-bottom:1px solid ${BORDER};vertical-align:top;width:36px;font-family:'Playfair Display',Georgia,serif;font-size:22px;font-weight:700;color:${ACCENT};">${r.rank}</td>
              <td style="padding:8px 0;border-bottom:1px solid ${BORDER};vertical-align:top;">
                <div style="font-size:14px;font-weight:600;color:${FG};">${esc(r.manager)}<span style="color:${MUTED};font-weight:400;font-size:12px;margin-left:8px;">${statLine}</span> ${luckBadge}</div>
                <div style="font-size:13px;color:${FG};line-height:1.5;margin-top:2px;">${esc(r.note)}</div>
              </td>
            </tr>
          `;
        })
        .join("");
      return `<table role="presentation" width="100%" style="border-collapse:collapse;margin:0 0 16px 0;">${rows}</table>`;
    }

    case "lore":
      return block(
        `<div style="font-family:'Playfair Display',Georgia,serif;font-size:16px;font-weight:700;color:${FG};margin:0 0 6px 0;">${esc(b.title)}</div>
         <div style="font-size:14px;line-height:1.6;color:${FG};">${esc(b.body)}</div>`,
      );

    case "preview_matchup": {
      const stakes = b.stakes
        ? `<div style="font-size:11px;color:${ACCENT};letter-spacing:0.14em;text-transform:uppercase;margin-bottom:6px;">${esc(b.stakes)}</div>`
        : "";
      const h2h = b.h2hLine
        ? `<div style="font-size:12px;color:${MUTED};font-style:italic;margin-top:6px;">${esc(b.h2hLine)}</div>`
        : "";
      return block(
        stakes +
          `<div style="font-family:'Playfair Display',Georgia,serif;font-size:16px;font-weight:700;color:${FG};margin-bottom:6px;">${esc(b.a.manager)} <span style="color:${MUTED};font-weight:400;">(${esc(b.a.record)})</span> vs ${esc(b.b.manager)} <span style="color:${MUTED};font-weight:400;">(${esc(b.b.record)})</span></div>
           <div style="font-size:14px;line-height:1.55;color:${FG};">${esc(b.narrative)}</div>` +
          h2h,
      );
    }

    case "nfl_watchlist": {
      const items = b.games
        .map((g) => {
          const k = new Date(g.kickoff);
          const time = isNaN(k.getTime())
            ? esc(g.kickoff)
            : k.toLocaleString("en-US", {
                weekday: "short",
                hour: "numeric",
                minute: "2-digit",
                timeZoneName: "short",
              });
          return `<tr>
            <td style="padding:8px 0;border-bottom:1px solid ${BORDER};vertical-align:top;">
              <div style="font-size:14px;font-weight:600;color:${FG};">${esc(g.away)} @ ${esc(g.home)}</div>
              <div style="font-size:12px;color:${MUTED};margin-top:2px;">${time}${g.spread ? " · " + esc(g.spread) : ""}</div>
              ${g.note ? `<div style="font-size:13px;color:${FG};margin-top:4px;">${esc(g.note)}</div>` : ""}
            </td>
          </tr>`;
        })
        .join("");
      return `<table role="presentation" width="100%" style="border-collapse:collapse;margin:0 0 16px 0;">${items}</table>`;
    }

    case "playoff_race": {
      const rows = b.rows
        .map(
          (r) => `<tr>
            <td style="padding:6px 8px 6px 0;border-bottom:1px solid ${BORDER};font-size:13px;color:${FG};">${r.seed}. ${esc(r.manager)}</td>
            <td style="padding:6px 8px;border-bottom:1px solid ${BORDER};text-align:right;font-size:13px;color:${FG};">${fmt(r.playoffPct)}%</td>
            <td style="padding:6px 0 6px 8px;border-bottom:1px solid ${BORDER};text-align:right;font-size:13px;color:${MUTED};">${fmt(r.byePct)}% bye</td>
          </tr>`,
        )
        .join("");
      return `<table role="presentation" width="100%" style="border-collapse:collapse;margin:0 0 12px 0;">${rows}</table>
              <div style="font-size:13px;color:${FG};line-height:1.55;">${esc(b.note)}</div>`;
    }

    case "trade_analysis": {
      const verdictLabel =
        b.verdict === "lopsided"
          ? "LOPSIDED"
          : b.verdict === "fair"
            ? "FAIR"
            : b.verdict === "wait_and_see"
              ? "WAIT & SEE"
              : null;
      const verdictColor =
        b.verdict === "lopsided"
          ? ACCENT
          : b.verdict === "fair"
            ? FG
            : MUTED;
      const verdictPill = verdictLabel
        ? `<span style="display:inline-block;padding:2px 8px;margin-bottom:6px;font-size:10px;letter-spacing:0.14em;border:1px solid ${verdictColor};color:${verdictColor};">${verdictLabel}</span>`
        : "";
      const columns = b.managers
        .map((mgr) => {
          const players = b.playersByManager[mgr] ?? [];
          const value = b.recentValueByManager?.[mgr];
          return `<td style="vertical-align:top;padding:8px;width:50%;">
            <div style="font-family:'Playfair Display',Georgia,serif;font-size:14px;font-weight:700;color:${FG};">${esc(mgr)}</div>
            ${value !== undefined ? `<div style="font-size:11px;color:${MUTED};margin-top:2px;">${fmt(value)} recent PPR acquired</div>` : ""}
            <ul style="padding-left:18px;margin:6px 0 0;">${players.map((p) => `<li style="font-size:13px;color:${FG};margin-bottom:2px;">${esc(p)}</li>`).join("")}</ul>
          </td>`;
        })
        .join("");
      return block(
        `${verdictPill}
         <table role="presentation" width="100%" style="border-collapse:collapse;margin:0 0 8px;">
           <tr>${columns}</tr>
         </table>
         <div style="font-size:14px;line-height:1.55;color:${FG};">${esc(b.narrative)}</div>`,
        { accent: b.verdict === "lopsided" },
      );
    }
  }
}

const SECTION_LABELS: Record<LetterBlock["type"], string | null> = {
  intro: null,
  recap_matchup: "Last week",
  spotlight: "Spotlight",
  power_rankings: "Power rankings",
  lore: "League lore",
  preview_matchup: "This week",
  nfl_watchlist: "NFL games to watch",
  playoff_race: "Playoff race",
  trade_analysis: "Trades",
};

export function renderBlocksToHtml(blocks: LetterBlock[]): string {
  let html = "";
  let lastSection: string | null = null;
  for (const b of blocks) {
    const label = SECTION_LABELS[b.type];
    if (label && label !== lastSection) {
      html += sectionHeading(label);
      lastSection = label;
    }
    html += renderBlock(b);
  }
  return html;
}

export function renderBlocksToText(blocks: LetterBlock[]): string {
  const out: string[] = [];
  let lastSection: string | null = null;
  for (const b of blocks) {
    const label = SECTION_LABELS[b.type];
    if (label && label !== lastSection) {
      out.push(`\n=== ${label.toUpperCase()} ===\n`);
      lastSection = label;
    }
    switch (b.type) {
      case "intro":
        out.push(b.body);
        break;
      case "recap_matchup":
        out.push(
          `${b.home.manager} ${fmt(b.home.points)} - ${fmt(b.away.points)} ${b.away.manager} (margin ${fmt(b.margin)})`,
        );
        out.push(b.narrative);
        if (b.decisivePlayer)
          out.push(
            `Decisive: ${b.decisivePlayer.player} (${fmt(b.decisivePlayer.points)}) for ${b.decisivePlayer.manager}`,
          );
        if (b.hero)
          out.push(
            `Hero: ${b.hero.player} (${fmt(b.hero.points)}) for ${b.hero.manager}`,
          );
        if (b.couldaWon)
          out.push(
            `Coulda won: ${b.couldaWon.manager} could've started ${b.couldaWon.benchIn} over ${b.couldaWon.starterOut} for +${fmt(b.couldaWon.pointsGained)}`,
          );
        break;
      case "spotlight":
      case "lore":
        out.push(`${b.title}\n${b.body}`);
        break;
      case "power_rankings":
        for (const r of b.rows) {
          out.push(
            r.pointsPerGame > 0
              ? `${r.rank}. ${r.manager} (${r.record}, ${fmt(r.pointsPerGame)} ppg) — ${r.note}`
              : `${r.rank}. ${r.manager} (${r.record}) — ${r.note}`,
          );
        }
        break;
      case "preview_matchup":
        out.push(
          `${b.a.manager} (${b.a.record}) vs ${b.b.manager} (${b.b.record})`,
        );
        if (b.stakes) out.push(`Stakes: ${b.stakes}`);
        out.push(b.narrative);
        if (b.h2hLine) out.push(b.h2hLine);
        break;
      case "nfl_watchlist":
        for (const g of b.games) {
          out.push(
            `${g.away} @ ${g.home} (${g.kickoff})${g.spread ? " " + g.spread : ""}${g.note ? " — " + g.note : ""}`,
          );
        }
        break;
      case "playoff_race":
        for (const r of b.rows) {
          out.push(
            `${r.seed}. ${r.manager}: ${fmt(r.playoffPct)}% playoffs, ${fmt(r.byePct)}% bye`,
          );
        }
        out.push(b.note);
        break;
      case "trade_analysis": {
        const v = b.verdict ? ` [${b.verdict.toUpperCase()}]` : "";
        out.push(`Trade between ${b.managers.join(" ↔ ")}${v}`);
        for (const mgr of b.managers) {
          const players = (b.playersByManager[mgr] ?? []).join(", ");
          const val = b.recentValueByManager?.[mgr];
          out.push(
            `  ${mgr} receives: ${players}${val !== undefined ? ` (${fmt(val)} recent PPR)` : ""}`,
          );
        }
        out.push(b.narrative);
        break;
      }
    }
  }
  return out.join("\n\n");
}
