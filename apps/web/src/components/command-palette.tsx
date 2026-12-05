"use client";
import { Command } from "cmdk";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Download, FileText, GitCompare, History, LayoutDashboard, Moon, Play, Search, Settings, Wand2, Lightbulb } from "lucide-react";
import { auditToJson, coerceStartUrl } from "@sitelens/core";
import { useAudit } from "@/lib/store";
import { useStartAudit } from "@/lib/use-run";
import { download, pathOnly, SEV_STYLES, cn } from "@/lib/utils";

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const audit = useAudit((s) => s.audit);
  const start = useStartAudit();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("sitelens:palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("sitelens:palette", onOpen);
    };
  }, []);

  const go = (fn: () => void) => {
    setOpen(false);
    setQuery("");
    fn();
  };
  const asUrl = coerceStartUrl(query);
  const findings = useMemo(() => {
    if (!audit) return [];
    const m = new Map<string, (typeof audit.findings)[number]>();
    audit.findings.forEach((f) => !m.has(f.title) && m.set(f.title, f));
    return [...m.values()];
  }, [audit]);

  const item = "flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-fg aria-selected:bg-sunken";
  const tab = (t: string) => router.push(`/audit${audit ? `?id=${encodeURIComponent(audit.id)}&` : "?"}tab=${t}`);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-[14vh] z-50 w-[min(640px,92vw)] -translate-x-1/2 overflow-hidden rounded-xl border border-line bg-elev shadow-card" aria-describedby={undefined}>
          <Dialog.Title className="sr-only">Command palette</Dialog.Title>
          <Command label="Command palette" shouldFilter={true} loop>
            <div className="flex items-center gap-2 border-b border-line px-3.5">
              <Search className="h-4 w-4 text-subtle" />
              <Command.Input value={query} onValueChange={setQuery} placeholder="Type a URL to audit, a command, or search findings…" className="h-12 w-full bg-transparent text-sm text-fg outline-none placeholder:text-subtle" />
              <span className="kbd">Esc</span>
            </div>
            <Command.List className="scroll-thin max-h-[56vh] overflow-y-auto p-1.5">
              <Command.Empty className="px-3 py-8 text-center text-sm text-muted">Nothing found.</Command.Empty>
              {asUrl && (
                <Command.Group heading="Audit" className="px-1 text-[11px] text-subtle [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5">
                  <Command.Item value={`audit ${query}`} onSelect={() => go(() => start(asUrl))} className={item}>
                    <Play className="h-4 w-4 text-accent" /> Audit <span className="font-mono text-muted">{asUrl}</span>
                    <ArrowRight className="ml-auto h-3.5 w-3.5 text-subtle" />
                  </Command.Item>
                </Command.Group>
              )}
              <Command.Group heading="Navigate" className="px-1 text-[11px] text-subtle [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5">
                <Command.Item onSelect={() => go(() => router.push("/"))} className={item}>
                  <Search className="h-4 w-4 text-muted" /> New audit
                </Command.Item>
                <Command.Item onSelect={() => go(() => router.push("/audit"))} className={item}>
                  <LayoutDashboard className="h-4 w-4 text-muted" /> Dashboard
                </Command.Item>
                <Command.Item onSelect={() => go(() => router.push("/compare"))} className={item}>
                  <GitCompare className="h-4 w-4 text-muted" /> Competitor comparison
                </Command.Item>
                <Command.Item onSelect={() => go(() => router.push("/history"))} className={item}>
                  <History className="h-4 w-4 text-muted" /> Audit history
                </Command.Item>
                <Command.Item onSelect={() => go(() => router.push("/settings"))} className={item}>
                  <Settings className="h-4 w-4 text-muted" /> Settings — engine, limits & PageSpeed key
                </Command.Item>
                <Command.Item onSelect={() => go(() => setTheme(resolvedTheme === "dark" ? "light" : "dark"))} className={item}>
                  <Moon className="h-4 w-4 text-muted" /> Toggle theme
                </Command.Item>
              </Command.Group>
              {audit && (
                <Command.Group heading="Current audit" className="px-1 text-[11px] text-subtle [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5">
                  {[
                    ["issues", "Open issues", FileText],
                    ["fixes", "Generate fixes", Wand2],
                    ["insights", "Website insights & action plan", Lightbulb],
                  ].map(([t, label, Icon]) => {
                    const I = Icon as typeof FileText;
                    return (
                      <Command.Item key={t as string} onSelect={() => go(() => tab(t as string))} className={item}>
                        <I className="h-4 w-4 text-muted" /> {label as string}
                      </Command.Item>
                    );
                  })}
                  <Command.Item onSelect={() => go(() => download(`sitelens-${new URL(audit.url).hostname}.json`, auditToJson(audit), "application/json"))} className={item}>
                    <Download className="h-4 w-4 text-muted" /> Export JSON
                  </Command.Item>
                </Command.Group>
              )}
              {findings.length > 0 && (
                <Command.Group heading="Findings" className="px-1 text-[11px] text-subtle [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5">
                  {findings.map((f) => (
                    <Command.Item key={f.id} value={`finding ${f.title} ${f.ruleId}`} onSelect={() => go(() => router.push(`/audit?id=${encodeURIComponent(audit!.id)}&tab=issues&q=${encodeURIComponent(f.title)}`))} className={item}>
                      <span className={cn("h-2 w-2 shrink-0 rounded-full", SEV_STYLES[f.severity].dot)} />
                      <span className="truncate">{f.title}</span>
                      <span className="ml-auto truncate font-mono text-[11px] text-subtle">{pathOnly(f.url)}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
