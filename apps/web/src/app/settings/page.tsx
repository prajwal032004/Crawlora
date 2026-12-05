import type { Metadata } from "next";
import { SettingsView } from "@/components/settings-view";
export const metadata: Metadata = { title: "Settings — crawl engine, limits and PageSpeed key", alternates: { canonical: "/settings" }, robots: { index: false, follow: true } };
export default function Page() {
  return <SettingsView />;
}
