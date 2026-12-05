/** Schema.org JSON-LD validation against Google rich-result requirements (subset). */

export interface SchemaSpec {
  required: string[];
  /** At least one of these groups must be present. */
  oneOf?: string[][];
  recommended: string[];
  docs?: string;
}

export const SCHEMA_SPECS: Record<string, SchemaSpec> = {
  Article: { required: ["headline"], recommended: ["image", "datePublished", "dateModified", "author"], docs: "https://developers.google.com/search/docs/appearance/structured-data/article" },
  BlogPosting: { required: ["headline"], recommended: ["image", "datePublished", "dateModified", "author"], docs: "https://developers.google.com/search/docs/appearance/structured-data/article" },
  NewsArticle: { required: ["headline"], recommended: ["image", "datePublished", "dateModified", "author"], docs: "https://developers.google.com/search/docs/appearance/structured-data/article" },
  Product: { required: ["name"], oneOf: [["offers", "review", "aggregateRating"]], recommended: ["image", "description", "brand", "sku"], docs: "https://developers.google.com/search/docs/appearance/structured-data/product" },
  Offer: { required: ["price", "priceCurrency"], recommended: ["availability", "url"] },
  BreadcrumbList: { required: ["itemListElement"], recommended: [], docs: "https://developers.google.com/search/docs/appearance/structured-data/breadcrumb" },
  ListItem: { required: ["position"], recommended: ["name", "item"] },
  FAQPage: { required: ["mainEntity"], recommended: [], docs: "https://developers.google.com/search/docs/appearance/structured-data/faqpage" },
  Question: { required: ["name", "acceptedAnswer"], recommended: [] },
  Answer: { required: ["text"], recommended: [] },
  Organization: { required: ["name"], recommended: ["url", "logo", "sameAs"], docs: "https://developers.google.com/search/docs/appearance/structured-data/organization" },
  LocalBusiness: { required: ["name", "address"], recommended: ["telephone", "openingHoursSpecification", "geo", "url", "image"], docs: "https://developers.google.com/search/docs/appearance/structured-data/local-business" },
  WebSite: { required: ["name", "url"], recommended: ["potentialAction"] },
  WebPage: { required: [], recommended: ["name"] },
  Person: { required: ["name"], recommended: ["url", "sameAs"] },
  Event: { required: ["name", "startDate", "location"], recommended: ["endDate", "image", "description", "offers", "eventStatus"], docs: "https://developers.google.com/search/docs/appearance/structured-data/event" },
  Recipe: { required: ["name", "image"], recommended: ["recipeIngredient", "recipeInstructions", "totalTime", "author"], docs: "https://developers.google.com/search/docs/appearance/structured-data/recipe" },
  Review: { required: ["itemReviewed", "author", "reviewRating"], recommended: [] },
  AggregateRating: { required: ["ratingValue"], oneOf: [["ratingCount", "reviewCount"]], recommended: ["bestRating"] },
  VideoObject: { required: ["name", "thumbnailUrl", "uploadDate"], recommended: ["description", "duration", "contentUrl", "embedUrl"], docs: "https://developers.google.com/search/docs/appearance/structured-data/video" },
  JobPosting: { required: ["title", "description", "datePosted", "hiringOrganization", "jobLocation"], recommended: ["validThrough", "employmentType", "baseSalary"], docs: "https://developers.google.com/search/docs/appearance/structured-data/job-posting" },
  SoftwareApplication: { required: ["name"], oneOf: [["offers", "aggregateRating", "review"]], recommended: ["operatingSystem", "applicationCategory"] },
  HowTo: { required: ["name", "step"], recommended: ["image", "totalTime"] },
  Course: { required: ["name", "description"], recommended: ["provider"] },
  ImageObject: { required: [], oneOf: [["contentUrl", "url"]], recommended: [] },
};

export interface SchemaIssue {
  type: string;
  path: string;
  level: "error" | "warning";
  message: string;
}

export interface SchemaNode {
  type: string;
  path: string;
  node: Record<string, unknown>;
}

export function collectNodes(data: unknown, path = "$", out: SchemaNode[] = []): SchemaNode[] {
  if (Array.isArray(data)) {
    data.forEach((d, i) => collectNodes(d, `${path}[${i}]`, out));
  } else if (data && typeof data === "object") {
    const o = data as Record<string, unknown>;
    const t = o["@type"];
    const types = typeof t === "string" ? [t] : Array.isArray(t) ? t.filter((x): x is string => typeof x === "string") : [];
    for (const type of types) out.push({ type: type.replace(/^https?:\/\/schema\.org\//, ""), path, node: o });
    for (const [k, v] of Object.entries(o)) if (k !== "@context" && typeof v === "object") collectNodes(v, `${path}.${k}`, out);
  }
  return out;
}

function present(v: unknown): boolean {
  if (v === undefined || v === null) return false;
  if (typeof v === "string") return v.trim().length > 0;
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

export function validateJsonLd(data: unknown): SchemaIssue[] {
  const issues: SchemaIssue[] = [];
  const roots = Array.isArray(data) ? data : [data];
  for (const r of roots) {
    if (r && typeof r === "object" && !Array.isArray(r)) {
      const ctx = (r as Record<string, unknown>)["@context"];
      if (!ctx || !JSON.stringify(ctx).includes("schema.org")) issues.push({ type: "(root)", path: "$", level: "error", message: "Missing or non-schema.org @context" });
    }
  }
  for (const { type, path, node } of collectNodes(data)) {
    const spec = SCHEMA_SPECS[type];
    if (!spec) continue;
    for (const p of spec.required) if (!present(node[p])) issues.push({ type, path, level: "error", message: `Missing required property "${p}"` });
    for (const group of spec.oneOf ?? []) if (!group.some((p) => present(node[p]))) issues.push({ type, path, level: "error", message: `Needs one of: ${group.join(", ")}` });
    for (const p of spec.recommended) if (!present(node[p])) issues.push({ type, path, level: "warning", message: `Missing recommended property "${p}"` });
    // Value sanity checks
    for (const dateProp of ["datePublished", "dateModified", "startDate", "endDate", "uploadDate", "datePosted"]) {
      const v = node[dateProp];
      if (typeof v === "string" && Number.isNaN(Date.parse(v))) issues.push({ type, path, level: "error", message: `"${dateProp}" is not a valid ISO 8601 date: ${v}` });
    }
    if (type === "Offer" && node.price !== undefined && Number.isNaN(Number(String(node.price).replace(/,/g, "")))) issues.push({ type, path, level: "error", message: `"price" should be numeric: ${String(node.price)}` });
    for (const urlProp of ["url", "logo", "image", "item"]) {
      const v = node[urlProp];
      if (typeof v === "string" && v && !/^https?:\/\//.test(v) && !v.startsWith("/")) issues.push({ type, path, level: "warning", message: `"${urlProp}" should be an absolute URL: ${v}` });
    }
  }
  return issues;
}
