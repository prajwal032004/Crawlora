import type { Metadata } from "next";
import { SettingsView } from "@/components/settings-view";
export const metadata: Metadata = { title: "Settings", alternates: { canonical: "/settings" }, robots: { index: false, follow: true } };
export default function Page() {
  return <SettingsView />;
}
