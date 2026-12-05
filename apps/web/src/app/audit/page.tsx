import { Suspense } from "react";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { AuditWorkspace } from "@/components/audit/workspace";
import { PageLoader } from "@/components/ui/primitives";

export const metadata: Metadata = pageMeta({ path: "/audit", title: "SEO audit dashboard — results, issues and fixes", noindex: true });

export default function AuditPage() {
  return (
    <Suspense fallback={<PageLoader message="Opening dashboard…" />}>
      <AuditWorkspace />
    </Suspense>
  );
}
