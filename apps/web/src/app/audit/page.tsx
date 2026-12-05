import { Suspense } from "react";
import type { Metadata } from "next";
import { AuditWorkspace } from "@/components/audit/workspace";
import { PageLoader } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Audit dashboard", alternates: { canonical: "/audit" }, robots: { index: false, follow: true } };

export default function AuditPage() {
  return (
    <Suspense fallback={<PageLoader message="Opening dashboard…" />}>
      <AuditWorkspace />
    </Suspense>
  );
}
