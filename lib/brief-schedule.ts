import type { NFLGame } from "./espn";
import type { League } from "@/types";

export type Weekday = "Sun" | "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat";

const WEEKDAY: Weekday[] = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * Get the 3-letter weekday for a JS Date interpreted in a given IANA timezone.
 * We can't just call `date.getDay()` because the cron process clock is UTC —
 * a Monday Night Football kickoff is late Mon UTC, but for a US-Pacific user
 * it's still Monday afternoon.
 */
export function weekdayInTz(date: Date, timezone: string): Weekday {
  // en-US with weekday:short returns "Mon", "Tue", etc.
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "short",
  });
  const short = fmt.format(date) as Weekday;
  // Guard: coerce any unexpected locale output.
  return WEEKDAY.includes(short) ? short : "Sun";
}

/**
 * Build a map of weekday → Set<team abbr> from ESPN scoreboard.
 * Uses the kickoff local-date in the *user's* timezone, so a Monday 8:15pm ET
 * kickoff lands on Monday for an ET user, Monday for an LA user (5:15pm),
 * but may slide into Tuesday for a user in Tokyo.
 */
export function teamsPlayingByWeekday(
  games: NFLGame[],
  timezone: string,
): Record<Weekday, Set<string>> {
  const out: Record<Weekday, Set<string>> = {
    Sun: new Set(),
    Mon: new Set(),
    Tue: new Set(),
    Wed: new Set(),
    Thu: new Set(),
    Fri: new Set(),
    Sat: new Set(),
  };
  for (const g of games) {
    if (!g.kickoff) continue;
    const when = new Date(g.kickoff);
    if (isNaN(when.getTime())) continue;
    const day = weekdayInTz(when, timezone);
    if (g.home.abbr) out[day].add(g.home.abbr);
    if (g.away.abbr) out[day].add(g.away.abbr);
  }
  return out;
}

/**
 * Should we send a briefing that covers THIS league on TODAY in the user's
 * local timezone?
 *
 *   • fantasy → Thursday only (good lineup-lock day + sets up the week).
 *   • real_team → the day that NFL team plays this week. Bye weeks → never.
 */
export function shouldBriefToday(
  league: Pick<League, "type" | "nfl_team">,
  now: Date,
  userTz: string,
  teamsByDay: Record<Weekday, Set<string>>,
): boolean {
  const today = weekdayInTz(now, userTz);
  if (league.type === "fantasy") {
    return today === "Thu";
  }
  if (league.type === "real_team") {
    if (!league.nfl_team) return false;
    return teamsByDay[today]?.has(league.nfl_team) ?? false;
  }
  return false;
}
