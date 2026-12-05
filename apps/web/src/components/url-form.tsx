"use client";
import { useState } from "react";
import { ArrowRight, Globe } from "lucide-react";
import { coerceStartUrl } from "@sitelens/core";
import { ENGINE_INFO } from "@/lib/fetchers";
import { useAudit, useSettings } from "@/lib/store";
import { useStartAudit } from "@/lib/use-run";
import { cn } from "@/lib/utils";
import Link from "next/link";

export function UrlForm({ autoFocus = false, size = "lg", examples = [] }: { autoFocus?: boolean; size?: "lg" | "md"; examples?: string[] }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const start = useStartAudit();
  const settings = useSettings((s) => s.settings);
  const running = useAudit((s) => s.status === "running");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const url = coerceStartUrl(value);
    if (!url) return setError("That doesn't look like a website address. Try something like example.com");
    setError(null);
    start(url);
  };

  return (
    <form onSubmit={submit} className="w-full" noValidate>
      <div
        className={cn(
          "group flex items-center gap-2 rounded-2xl border border-line-strong bg-elev p-2 shadow-card transition focus-within:border-accent focus-within:ring-4 focus-within:ring-[var(--ring)]",
          error && "border-bad",
        )}
      >
        <Globe className={cn("ml-3 shrink-0 text-subtle", size === "lg" ? "h-5 w-5" : "h-4 w-4")} aria-hidden />
        <label htmlFor="site-url" className="sr-only">
          Website URL
        </label>
        <input
          id="site-url"
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          inputMode="url"
          autoComplete="url"
          spellCheck={false}
          placeholder="yourwebsite.com"
          aria-invalid={!!error}
          aria-describedby={error ? "url-error" : "url-hint"}
          className={cn("min-w-0 flex-1 bg-transparent font-mono text-fg outline-none placeholder:text-subtle", size === "lg" ? "h-12 text-base sm:text-lg" : "h-10 text-base sm:text-[15px]")}
        />
        <button
          type="submit"
          disabled={running}
          className={cn(
            "inline-flex shrink-0 items-center gap-2 rounded-xl bg-fg font-medium text-bg transition hover:opacity-90 active:scale-[0.98] disabled:opacity-60",
            size === "lg" ? "h-12 px-4 text-[15px] sm:px-5" : "h-10 px-4 text-sm",
          )}
        >
          {running ? "Auditing…" : <><span className="sm:hidden">Audit</span><span className="hidden sm:inline">Audit site</span></>}
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
      {error ? (
        <p id="url-error" className="mt-2 pl-2 text-sm text-bad" role="alert">
          {error}
        </p>
      ) : (
        <p id="url-hint" className="mt-2.5 pl-2 text-[13px] text-muted">
          Engine: <span className="text-fg">{ENGINE_INFO[settings.engine].label}</span> · up to {settings.maxPages} pages ·{" "}
          <Link href="/settings" className="underline decoration-line-strong underline-offset-2 hover:text-fg">
            change
          </Link>
        </p>
      )}
      {examples.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <span className="scribble text-lg">or try</span>
          {examples.map((ex) => (
            <button
              key={ex}
              type="button"
              disabled={running}
              onClick={() => {
                setValue(ex);
                const url = coerceStartUrl(ex);
                if (url) start(url);
              }}
              className="rounded-full border border-line-strong bg-elev px-3 py-1 font-mono text-[12.5px] text-muted transition hover:border-accent hover:text-fg disabled:opacity-50"
            >
              {ex}
            </button>
          ))}
        </div>
      )}
    </form>
  );
}
