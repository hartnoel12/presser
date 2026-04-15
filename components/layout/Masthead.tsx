import Link from "next/link";
import { cn } from "@/lib/utils";

export function Masthead({
  size = "md",
  href = "/",
  className,
}: {
  size?: "sm" | "md" | "lg" | "xl";
  href?: string | null;
  className?: string;
}) {
  const sizeClasses = {
    sm: "text-lg tracking-[0.3em]",
    md: "text-xl tracking-[0.35em]",
    lg: "text-3xl tracking-[0.4em]",
    xl: "text-5xl sm:text-7xl tracking-[0.18em]",
  }[size];

  const inner = (
    <span
      className={cn(
        "relative inline-block font-display font-bold text-foreground",
        sizeClasses,
        className,
      )}
    >
      THE PRESSER
      <span
        className="absolute left-0 right-0 mt-1 block h-px bg-accent"
        aria-hidden
      />
    </span>
  );

  if (!href) return inner;
  return (
    <Link href={href} className="inline-block">
      {inner}
    </Link>
  );
}
