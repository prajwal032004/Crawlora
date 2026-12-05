import type { Metadata } from "next";
import { CompareView } from "@/components/compare-view";
export const metadata: Metadata = {
  title: "Compare competitor websites — free SEO comparison",
  description: "Compare SEO scores, metadata, structured data, performance and topic gaps of up to five websites side by side. Free, open source, no sign-up.",
  alternates: { canonical: "/compare" },
  openGraph: { type: "website", url: "/compare", title: "Compare competitor websites — free SEO comparison", images: [{ url: "/og.png", width: 1200, height: 630 }] },
};
export default function Page() {
  return <CompareView />;
}
