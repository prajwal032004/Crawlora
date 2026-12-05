import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { SettingsView } from "@/components/settings-view";
export const metadata: Metadata = pageMeta({ path: "/settings", title: "Settings — crawl engine, limits and PageSpeed key", noindex: true });
export default function Page() {
  return <SettingsView />;
}
