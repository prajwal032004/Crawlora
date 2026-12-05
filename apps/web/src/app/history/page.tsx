import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { HistoryView } from "@/components/history-view";
export const metadata: Metadata = pageMeta({ path: "/history", title: "Audit history — past SEO audits in this browser", noindex: true });
export default function Page() {
  return <HistoryView />;
}
