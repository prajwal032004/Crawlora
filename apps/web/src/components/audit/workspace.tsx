"use client";
import { useDeferredValue, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Lightbulb, Braces, Download, FileText, Gauge, Globe, LayoutDashboard, Network, RefreshCw, ScanSearch, Share2, ShieldCheck, Sparkles, Accessibility, Wand2, Image as ImageIcon } from "lucide-react";
import { db } from "@/lib/db";
import { useAudit } from "@/lib/store";
import { useStartAudit } from "@/lib/use-run";
import { Badge, Button, EmptyState, PageLoader, Spinner, Tabs, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { useBusyProgress } from "@/components/route-progress";
import { ImagesPanel } from "./images";
import { UrlForm } from "@/components/url-form";
import { timeAgo } from "@/lib/utils";
import { LiveProgress } from "./live-progress";
import { Overview } from "./overview";
import { IssuesPanel } from "./issues";
import { PagesTable } from "./pages-table";
import { SocialPanel } from "./social";
import { KeywordsPanel } from "./keywords";
import { PerformancePanel } from "./performance";
import { AccessibilityPanel } from "./accessibility";
import { SecurityPanel } from "./security";
import { AiReadinessPanel } from "./ai-readiness";
import { ExportPanel } from "./export";
import { ENGINE_INFO, type EngineKind } from "@/lib/fetchers";

// Heavier panels (charts, code generators, insights) load on first open.
const StructurePanel = dynamic(() => import("./structure").then((m) => m.StructurePanel), { loading: () => <PageLoader message="Loading structure…" /> });
const FixesPanel = dynamic(() => import("./fixes").then((m) => m.FixesPanel), { loading: () => <PageLoader message="Preparing fixes…" /> });
const InsightsPanel = dynamic(() => import("./insights").then((m) => m.InsightsPanel), { loading: () => <PageLoader message="Building insights…" /> });

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "insights", label: "Insights", icon: Lightbulb },
  { id: "issues", label: "Issues", icon: AlertTriangle },
  { id: "pages", label: "Pages", icon: FileText },
  { id: "structure", label: "Structure", icon: Network },
  { id: "social", label: "Social", icon: Share2 },
  { id: "images", label: "Images", icon: ImageIcon },
  { id: "content", label: "Content & Keywords", icon: ScanSearch },
  { id: "schema", label: "Schema", icon: Braces },
  { id: "performance", label: "Performance", icon: Gauge },
  { id: "accessibility", label: "Accessibility", icon: Accessibility },
  { id: "security", label: "Security", icon: ShieldCheck },
  { id: "ai", label: "AI Readiness", icon: Sparkles },
  { id: "fixes", label: "Fixes", icon: Wand2 },
  { id: "export", label: "Export", icon: Download },
] as const;

export function AuditWorkspace() {
  const params = useSearchParams();
  const router = useRouter();
  const { status, audit, error, url, set } = useAudit();
  const start = useStartAudit();
  const id = params.get("id");
  const paramTab = params.get("tab") ?? "overview";
  // Local tab state switches instantly; the URL is updated without a server round-trip.
  const [tab, setTabState] = useState(paramTab);
  useEffect(() => setTabState(paramTab), [paramTab]);
  // Render heavy panels in the background: the trigger highlights at once, content follows.
  const shownTab = useDeferredValue(tab);
  const switching = tab !== shownTab;
  useBusyProgress(switching);
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!id || status === "running" || audit?.id === id) return;
    setLoading(true);
    db.audits
      .get(id)
      .then((row) => {
        if (row) set({ audit: row.data, status: "done", url: row.url });
        else setNotFound(true);
      })
      .finally(() => setLoading(false));
  }, [id, status, audit?.id, set]);

  useEffect(() => {
    // No id: show the latest audit from history if nothing is loaded.
    if (id || audit || status === "running") return;
    db.audits
      .orderBy("createdAt")
      .reverse()
      .filter((a) => a.kind === "primary")
      .first()
      .then((row) => row && router.replace(`/audit?id=${encodeURIComponent(row.id)}`));
  }, [id, audit, status, router]);

  const setTab = (t: string) => {
    setTabState(t);
    const sp = new URLSearchParams(window.location.search);
    sp.set("tab", t);
    sp.delete("q");
    window.history.replaceState(window.history.state, "", `/audit?${sp.toString()}`);
  };

  if (status === "running") return <LiveProgress />;

  if (status === "error")
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <EmptyState
          icon={<AlertTriangle className="h-5 w-5 text-bad" />}
          title="The audit couldn't finish"
          description={<span className="break-words">{error}</span>}
          action={
            <div className="flex flex-col items-center gap-3">
              <Button onClick={() => url && start(url)}>
                <RefreshCw className="h-4 w-4" /> Try again
              </Button>
              <a href="/settings" className="text-[13px] text-muted underline underline-offset-2">
                Change crawl engine
              </a>
            </div>
          }
        />
      </div>
    );

  if (!audit) {
    if (loading) return <PageLoader message="Loading audit…" />;
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <EmptyState
          icon={<Globe className="h-5 w-5" />}
          title={notFound ? "Audit not found" : "No audit yet"}
          scribble="start with any url"
          description={notFound ? "It may have been deleted from this browser's storage." : "Run your first audit — results are stored only in this browser."}
        />
        <UrlForm autoFocus />
      </div>
    );
  }

  const counts = { critical: 0, high: 0 } as Record<string, number>;
  audit.findings.forEach((f) => (counts[f.severity] = (counts[f.severity] ?? 0) + 1));

  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-20 sm:px-6">
      <div className="flex flex-col gap-3 py-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
            <span>Audit</span>
            <span>·</span>
            <span>{timeAgo(audit.createdAt)}</span>
            <span>·</span>
            <Badge>{ENGINE_INFO[(audit.crawl.engine.startsWith("companion") ? "companion" : audit.crawl.engine === "browser-direct" ? "direct" : "proxy") as EngineKind].label}</Badge>
            {audit.crawl.limits.hitPageLimit && <Badge tone="warn">page limit reached ({audit.crawl.limits.maxPages})</Badge>}
          </div>
          <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight text-fg">{new URL(audit.url).hostname}</h1>
          <a href={audit.url} target="_blank" rel="noreferrer" className="font-mono text-[13px] text-muted hover:text-fg">
            {audit.url}
          </a>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => start(audit.url)}>
            <RefreshCw className="h-3.5 w-3.5" /> Re-audit
          </Button>
          <Button size="sm" onClick={() => setTab("fixes")}>
            <Wand2 className="h-3.5 w-3.5" /> Generate fixes
          </Button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <div className="sticky top-14 z-30 -mx-4 border-b border-line bg-bg/90 px-4 pb-2 pt-1 backdrop-blur sm:-mx-6 sm:px-6">
          <TabsList>
            {TABS.map(({ id: t, label, icon: Icon }) => (
              <TabsTrigger key={t} value={t}>
                <Icon className="h-3.5 w-3.5" />
                {label}
                {t === "issues" && (counts.critical ?? 0) + (counts.high ?? 0) > 0 && <span className="ml-0.5 rounded bg-bad/15 px-1 text-[10px] font-semibold text-bad">{(counts.critical ?? 0) + (counts.high ?? 0)}</span>}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <div className="relative pt-6" role="tabpanel" aria-busy={switching}>
          {switching && (
            <div className="pointer-events-none absolute inset-x-0 top-6 z-20 flex justify-center">
              <span className="flex items-center gap-2 rounded-full border border-line bg-elev px-3 py-1.5 text-[12px] text-muted shadow-card">
                <Spinner className="h-3.5 w-3.5" /> Loading {TABS.find((x) => x.id === tab)?.label ?? ""}…
              </span>
            </div>
          )}
          <div className={switching ? "opacity-60 transition-opacity" : "transition-opacity"}>
            <Panel tab={shownTab} audit={audit} query={params.get("q") ?? ""} onNavigate={setTab} />
          </div>
        </div>
      </Tabs>
    </div>
  );
}

const SCHEMA_CATS = ["structured-data"] as const;

function Panel({ tab, audit, query, onNavigate }: { tab: string; audit: NonNullable<ReturnType<typeof useAudit.getState>["audit"]>; query: string; onNavigate: (t: string) => void }) {
  switch (tab) {
    case "issues":
      return <IssuesPanel audit={audit} initialQuery={query} />;
    case "pages":
      return <PagesTable audit={audit} />;
    case "structure":
      return <StructurePanel audit={audit} />;
    case "social":
      return <SocialPanel audit={audit} />;
    case "images":
      return <ImagesPanel audit={audit} />;
    case "content":
      return <KeywordsPanel audit={audit} />;
    case "schema":
      return <IssuesPanel audit={audit} categories={[...SCHEMA_CATS]} title="Structured data" schemaInventory />;
    case "performance":
      return <PerformancePanel audit={audit} />;
    case "accessibility":
      return <AccessibilityPanel audit={audit} />;
    case "security":
      return <SecurityPanel audit={audit} />;
    case "ai":
      return <AiReadinessPanel audit={audit} />;
    case "fixes":
      return <FixesPanel audit={audit} />;
    case "insights":
      return <InsightsPanel audit={audit} onNavigate={onNavigate} />;
    case "export":
      return <ExportPanel audit={audit} />;
    default:
      return <Overview audit={audit} onNavigate={onNavigate} />;
  }
}
