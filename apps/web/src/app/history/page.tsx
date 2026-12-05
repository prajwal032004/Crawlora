import type { Metadata } from "next";
import { HistoryView } from "@/components/history-view";
export const metadata: Metadata = { title: "Audit history — past SEO audits in this browser", alternates: { canonical: "/history" }, robots: { index: false, follow: true } };
export default function Page() {
  return <HistoryView />;
}
