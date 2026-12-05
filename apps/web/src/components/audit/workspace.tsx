"use client";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Bot, Braces, Download, FileText, Gauge, Globe, LayoutDashboard, Network, RefreshCw, ScanSearch, Share2, ShieldCheck, Sparkles, Accessibility, Wand2, Image as ImageIcon } from "lucide-react";
import { db } from "@/lib/db";
import { useAudit } from "@/lib/store";
import { useStartAudit } from "@/lib/use-run";
import { Badge, Button, EmptyState, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { UrlForm } from "@/components/url-form";
import { timeAgo } from "@/lib/utils";
import { LiveProgress } from "./live-progress";
import { Overview } from "./overview";
import { IssuesPanel } from "./issues";
import { PagesTable } from "./pages-table";
import { SocialPanel } from "./social";
import { KeywordsPanel } from "./keywords";
import { StructurePanel } from "./structure";
import { PerformancePanel } from "./performance";
import { AccessibilityPanel } from "./accessibility";
import { SecurityPanel } from "./security";
import { AiReadinessPanel } from "./ai-readiness";
import { FixesPanel } from "./fixes";
import { CopilotPanel } from "./copilot";
import { ExportPanel } from "./export";
import { ENGINE_INFO, type EngineKind } from "@/lib/fetchers";

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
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
  { id: "copilot", label: "Copilot", icon: Bot },
  { id: "export", label: "Export", icon: Download },
] as const;

export function AuditWorkspace() {
  const params = useSearchParams();
  const router = useRouter();
  const { status, audit, error, url, set } = useAudit();
  const start = useStartAudit();
  const id = params.get("id");
  const tab = params.get("tab") ?? "overview";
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
    const sp = new URLSearchParams(params.toString());
    sp.set("tab", t);
    sp.delete("q");
    router.replace(`/audit?${sp.toString()}`, { scroll: false });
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
    if (loading) return <div className="mx-auto max-w-[1400px] px-6 py-16 text-sm text-muted">Loading audit…</div>;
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
        <div className="pt-6">
          <TabsContent value="overview">
            <Overview audit={audit} onNavigate={setTab} />
          </TabsContent>
          <TabsContent value="issues">
            <IssuesPanel audit={audit} initialQuery={params.get("q") ?? ""} />
          </TabsContent>
          <TabsContent value="pages">
            <PagesTable audit={audit} />
          </TabsContent>
          <TabsContent value="structure">
            <StructurePanel audit={audit} />
          </TabsContent>
          <TabsContent value="social">
            <SocialPanel audit={audit} />
          </TabsContent>
          <TabsContent value="images">
            <IssuesPanel audit={audit} categories={["images"]} title="Image SEO" extraRules={["images/dimensions", "images/lazy-loading", "images/lcp-lazy"]} />
          </TabsContent>
          <TabsContent value="content">
            <KeywordsPanel audit={audit} />
          </TabsContent>
          <TabsContent value="schema">
            <IssuesPanel audit={audit} categories={["structured-data"]} title="Structured data" schemaInventory />
          </TabsContent>
          <TabsContent value="performance">
            <PerformancePanel audit={audit} />
          </TabsContent>
          <TabsContent value="accessibility">
            <AccessibilityPanel audit={audit} />
          </TabsContent>
          <TabsContent value="security">
            <SecurityPanel audit={audit} />
          </TabsContent>
          <TabsContent value="ai">
            <AiReadinessPanel audit={audit} />
          </TabsContent>
          <TabsContent value="fixes">
            <FixesPanel audit={audit} />
          </TabsContent>
          <TabsContent value="copilot">
            <CopilotPanel audit={audit} />
          </TabsContent>
          <TabsContent value="export">
            <ExportPanel audit={audit} />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
