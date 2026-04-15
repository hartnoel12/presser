import * as React from "react";
import { cn } from "@/lib/utils";

type Variant = "default" | "accent" | "outline" | "pro";

export function Badge({
  className,
  variant = "default",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: Variant }) {
  const variantClasses: Record<Variant, string> = {
    default: "bg-muted text-muted-foreground",
    accent: "bg-accent/15 text-accent",
    outline: "border border-border text-muted-foreground",
    pro: "border border-accent text-accent",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.14em]",
        variantClasses[variant],
        className,
      )}
      {...props}
    />
  );
}
