import { Suspense } from "react";
import type { Metadata } from "next";
import { AuditWorkspace } from "@/components/audit/workspace";

export const metadata: Metadata = { title: "Audit dashboard", alternates: { canonical: "/audit" }, robots: { index: false, follow: true } };

export default function AuditPage() {
  return (
    <Suspense fallback={null}>
      <AuditWorkspace />
    </Suspense>
  );
}
