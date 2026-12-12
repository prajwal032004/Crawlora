"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Command, Menu, Moon, Search, Sun, X } from "lucide-react";
import { Logo } from "./logo";
import { cn } from "@/lib/utils";
import { site } from "@/site.config";

const NAV = [
  { href: "/audit", label: "Dashboard" },
  { href: "/compare", label: "Compare" },
  { href: "/history", label: "History" },
  { href: "/settings", label: "Settings" },
  { href: "/tour", label: "Tour" },
];

export function SiteHeader() {
  const path = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const palette = () => {
    setOpen(false);
    window.dispatchEvent(new CustomEvent("sitelens:palette"));
  };
  return (
    <header className="no-print sticky top-0 z-40 border-b border-line bg-bg/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-6 px-4 sm:px-6">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={cn("rounded-md px-2.5 py-1.5 text-[13px] font-medium transition", path.startsWith(n.href) ? "text-fg" : "text-muted hover:text-fg")}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={palette} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-sunken hover:text-fg sm:hidden" aria-label="Search and commands">
            <Search className="h-4 w-4" />
          </button>
          <button
            onClick={palette}
            className="hidden h-8 items-center gap-2 rounded-lg border border-line bg-sunken pl-2.5 pr-1.5 text-[13px] text-muted transition hover:text-fg sm:inline-flex"
          >
            <Command className="h-3.5 w-3.5" />
            <span>Search & commands</span>
            <span className="kbd">Ctrl K</span>
          </button>
          <a href={site.repo} target="_blank" rel="noreferrer" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-sunken hover:text-fg" aria-label="Source code on GitHub">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
              <path d="M12 .5a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1.1-.8.1-.7.1-.7 1.2.1 1.9 1.2 1.9 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.6 18.3 5 18.3 5c.7 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .5Z" />
            </svg>
          </a>
          <button
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-sunken hover:text-fg"
            aria-label="Toggle colour theme"
          >
            <Sun className="hidden h-4 w-4 dark:block" />
            <Moon className="h-4 w-4 dark:hidden" />
          </button>
          <button
            onClick={() => setOpen((o) => !o)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-sunken hover:text-fg md:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-nav"
          >
            {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="Main" className="fade-in border-t border-line bg-bg/95 px-4 pb-4 pt-2 backdrop-blur-md md:hidden">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cn("flex items-center justify-between rounded-lg px-3 py-3 text-[15px] font-medium transition", path.startsWith(n.href) ? "bg-sunken text-fg" : "text-muted hover:bg-sunken hover:text-fg")}
            >
              {n.label}
            </Link>
          ))}
          <p className="scribble px-3 pt-3 text-lg">enter a url to start</p>
        </nav>
      )}
    </header>
  );
}
