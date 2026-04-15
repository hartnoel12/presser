"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { NewsletterType } from "@/types";

const TABS: Array<{ id: NewsletterType | "all"; label: string }> = [
  { id: "all", label: "All" },
  { id: "personal_pulse", label: "Personal Pulse" },
  { id: "league_letter", label: "League Letter" },
];

export function BriefingFilters({
  type,
  leagueId,
  leagues,
}: {
  type: NewsletterType | "all";
  leagueId: string;
  leagues: Array<{ id: string; league_name: string; type: string; nfl_team: string | null }>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function go(patch: { type?: string; league?: string }) {
    const next = new URLSearchParams(params.toString());
    Object.entries(patch).forEach(([k, v]) => {
      if (!v || v === "all") next.delete(k);
      else next.set(k, v);
    });
    router.push(`${pathname}?${next.toString()}`);
  }

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-border pb-3">
      <div className="flex gap-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => go({ type: t.id })}
            className={cn(
              "px-3 py-1.5 text-sm transition-colors",
              type === t.id
                ? "bg-muted text-foreground border-b-2 border-accent -mb-[calc(0.75rem+2px)] pb-[calc(0.375rem+2px)]"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <select
        value={leagueId}
        onChange={(e) => go({ league: e.target.value })}
        className="ml-auto h-9 bg-muted border border-border px-3 text-sm outline-none focus:border-accent"
      >
        <option value="all">All leagues</option>
        {leagues.map((l) => (
          <option key={l.id} value={l.id}>
            {l.type === "real_team" ? l.nfl_team : l.league_name}
          </option>
        ))}
      </select>
    </div>
  );
}
