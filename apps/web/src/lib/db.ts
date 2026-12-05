import Dexie, { type Table } from "dexie";
import type { AuditResult } from "@sitelens/core";

export interface StoredAudit {
  id: string;
  url: string;
  host: string;
  createdAt: string;
  overall: number;
  findings: number;
  pages: number;
  /** "primary" audits appear in history; "competitor" ones are created by comparisons. */
  kind: "primary" | "competitor";
  data: AuditResult;
}

export interface ChatMessage {
  id?: number;
  auditId: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

class SiteLensDB extends Dexie {
  audits!: Table<StoredAudit, string>;
  chats!: Table<ChatMessage, number>;
  constructor() {
    super("sitelens");
    this.version(1).stores({
      audits: "id, host, createdAt, kind",
      chats: "++id, auditId, createdAt",
    });
  }
}

export const db = typeof window !== "undefined" ? new SiteLensDB() : (null as unknown as SiteLensDB);

export async function saveAudit(audit: AuditResult, kind: StoredAudit["kind"] = "primary") {
  await db.audits.put({
    id: audit.id,
    url: audit.url,
    host: new URL(audit.url).hostname,
    createdAt: audit.createdAt,
    overall: audit.overall,
    findings: audit.findings.length,
    pages: audit.stats.pagesCrawled,
    kind,
    data: audit,
  });
}

export async function previousAuditFor(audit: AuditResult): Promise<StoredAudit | undefined> {
  const host = new URL(audit.url).hostname;
  const list = await db.audits.where("host").equals(host).toArray();
  return list.filter((a) => a.id !== audit.id && a.kind === "primary" && a.createdAt < audit.createdAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}
