"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Newspaper, Settings, CreditCard, LogOut } from "lucide-react";
import { Masthead } from "./Masthead";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { signOut } from "@/app/(auth)/actions";
import type { PlanTier } from "@/types";

const links = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/briefings", label: "Briefings", icon: Newspaper },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/billing", label: "Billing", icon: CreditCard },
];

export function Sidebar({
  email,
  plan,
}: {
  email: string;
  plan: PlanTier;
}) {
  const pathname = usePathname();
  return (
    <aside className="hidden md:flex md:w-[220px] md:flex-col md:fixed md:inset-y-0 md:left-0 border-r border-border bg-card px-5 py-6">
      <Masthead size="sm" />
      <nav className="mt-10 flex flex-col gap-1">
        {links.map(({ href, label, icon: Icon }) => {
          const active =
            pathname === href || pathname.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-muted text-foreground border-l-2 border-accent -ml-[2px] pl-[calc(0.75rem+2px)]"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto space-y-4">
        <div>
          <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground mb-1.5">
            Plan
          </div>
          <Badge variant={plan === "free" ? "outline" : "accent"}>
            {plan}
          </Badge>
        </div>
        <div className="border-t border-border pt-4">
          <div className="text-xs text-muted-foreground truncate mb-2">
            {email}
          </div>
          <form action={signOut}>
            <button
              type="submit"
              className="flex items-center gap-2 text-xs text-muted-foreground hover:text-accent transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
