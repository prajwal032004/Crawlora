import type { Metadata } from "next";
import { site } from "@/site.config";

/**
 * Complete per-page metadata. Next.js replaces (not merges) a parent's `openGraph`, so every page
 * builds its full set here: title, description, canonical, og:url/og:image and robots.
 */
export function pageMeta({ path, title, description = site.description, noindex = false, absoluteTitle = false }: { path: string; title: string; description?: string; noindex?: boolean; absoluteTitle?: boolean }): Metadata {
  const ogTitle = absoluteTitle ? title : `${title} · ${site.name}`;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: site.name,
      locale: site.locale,
      url: path,
      title: ogTitle,
      description,
      images: [{ url: "/og.jpg", width: 1200, height: 630, alt: `${site.name} — ${site.headline}`, type: "image/jpeg" }],
    },
    twitter: { card: "summary_large_image", title: ogTitle, description, images: ["/og.jpg"] },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}
