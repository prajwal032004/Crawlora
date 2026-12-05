"use client";
import type { AuditResult } from "@sitelens/core";
import { Select } from "@/components/ui/primitives";

export function htmlUrls(audit: AuditResult) {
  return audit.crawl.pages.filter((p) => p.data && p.status === 200).map((p) => p.finalUrl);
}

export function PagePicker({ audit, value, onChange }: { audit: AuditResult; value: string; onChange: (v: string) => void }) {
  return <Select value={value} onChange={onChange} options={htmlUrls(audit).map((u) => ({ value: u, label: new URL(u).pathname }))} className="max-w-[280px]" />;
}
