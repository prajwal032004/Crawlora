import Link from "next/link";
import { cn } from "@/lib/utils";
import { site } from "@/site.config";

/** Brand mark: lens glyph + handwritten wordmark set in MyCustomFont. */
export function Logo({ className, size = "md" }: { className?: string; size?: "md" | "lg" }) {
  return (
    <Link href="/" className={cn("group inline-flex items-center gap-2", className)} aria-label={`${site.name} home`}>
      <svg viewBox="0 0 32 32" className={cn(size === "lg" ? "h-8 w-8" : "h-6 w-6", "text-fg")} aria-hidden>
        <circle cx="14" cy="14" r="9" fill="none" stroke="currentColor" strokeWidth="2.6" />
        <path d="M21 21l6.5 6.5" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M9.5 15.5l3 3 6-7" fill="none" stroke="var(--accent)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className={cn("font-brandmark text-fg", size === "lg" ? "text-[30px]" : "text-[23px]")}>{site.name}</span>
    </Link>
  );
}
