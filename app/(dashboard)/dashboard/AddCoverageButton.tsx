"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AddLeagueModal } from "@/components/league/AddLeagueModal";
import type { PlanTier } from "@/types";

export function AddCoverageButton({
  planTier,
  leagueCount,
}: {
  planTier: PlanTier;
  leagueCount: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" />
        Add coverage
      </Button>
      <AddLeagueModal
        open={open}
        onClose={() => setOpen(false)}
        planTier={planTier}
        leagueCount={leagueCount}
      />
    </>
  );
}
