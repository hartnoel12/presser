import { XMLParser } from "fast-xml-parser";

export type PlayerNewsItem = {
  playerName: string;
  team: string | null;
  headline: string;
  rawText: string;
  publishedAt: string;
};

const RSS_URL = "https://www.rotowire.com/rss/news.php?sport=NFL";

// Rotowire headlines typically look like:
//   "PlayerName (TEAM) - note"
// or "PlayerName, TEAM - note"
export function parseHeadline(title: string): { playerName: string; team: string | null } {
  const paren = title.match(/^(.+?)\s*\(([A-Z]{2,3})\)/);
  if (paren) return { playerName: paren[1].trim(), team: paren[2] };
  const comma = title.match(/^(.+?),\s*([A-Z]{2,3})\s*-/);
  if (comma) return { playerName: comma[1].trim(), team: comma[2] };
  const dash = title.split(" - ")[0];
  return { playerName: dash.trim(), team: null };
}

type RssItem = {
  title?: string;
  description?: string;
  pubDate?: string;
  link?: string;
};

export async function fetchAndParseRSS(): Promise<PlayerNewsItem[]> {
  const res = await fetch(RSS_URL, {
    headers: { "User-Agent": "ThePresser/1.0 (+newsletter)" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Rotowire RSS -> ${res.status}`);
  const xml = await res.text();
  const parser = new XMLParser({ ignoreAttributes: true });
  const parsed = parser.parse(xml) as {
    rss?: { channel?: { item?: RssItem | RssItem[] } };
  };
  const raw = parsed.rss?.channel?.item;
  const items: RssItem[] = Array.isArray(raw) ? raw : raw ? [raw] : [];

  return items
    .filter((i) => i.title && i.pubDate)
    .map((i) => {
      const title = String(i.title);
      const { playerName, team } = parseHeadline(title);
      return {
        playerName,
        team,
        headline: title,
        rawText: String(i.description ?? title),
        publishedAt: new Date(i.pubDate!).toISOString(),
      };
    });
}
