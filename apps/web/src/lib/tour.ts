/**
 * The video tour: one source for the player, the watch page, its transcript, JSON-LD and the video sitemap.
 * Times are seconds into the video file.
 */
export const tour = {
  path: "/tour",
  title: "Free SEO audit of a real website, in 3 minutes",
  description:
    "Watch a free SEO audit of a real website from start to finish: the crawl, scores, technical SEO issues, Open Graph, images, schema, speed, accessibility, AI readiness and copy-ready fixes.",
  file: "/tour/crawlora-seo-audit-tour.mp4",
  captions: "/tour/crawlora-seo-audit-tour.vtt",
  poster: "/tour/poster.jpg",
  thumbnail: "/tour/seo-audit-video-thumbnail.jpg",
  seconds: 183,
  isoDuration: "PT3M3S",
  published: "2026-12-12T18:00:00+05:30",
} as const;

export const CHAPTERS: { t: number; title: string; text: string }[] = [
  { t: 0, title: "Meet Crawlora", text: "Your website is talking to Google, to social apps, and now to AI. But what is it actually saying? This is Crawlora." },
  { t: 11.2, title: "Enter a URL", text: "Let's try it on a real site. Paste any address, and press Audit. No account. No API key." },
  { t: 19.8, title: "The live crawl", text: "Crawlora reads a site the way a search engine does. It respects the robots file, follows the sitemap, then checks pages, links and images, live. This portfolio took thirty-four seconds." },
  { t: 34.1, title: "Overview", text: "Here's the verdict. Ninety-two out of a hundred. Twelve categories each get their own score, so you can see where points are lost. And the biggest problems are listed first." },
  { t: 46, title: "Insights", text: "Insights turns that into a plan. It profiles the whole site, then ranks every issue by how much fixing it would help. Here, heavy images come first." },
  { t: 57.1, title: "Issues", text: "So let's open that one. You get why it matters, how to fix it, and how to check that it worked. Plus the exact files to blame. This one is almost twenty-three megabytes." },
  { t: 69.3, title: "Pages & structure", text: "Pages lists every address, with its status, depth and response time. Structure draws the site as a tree, and spots orphan pages that nothing links to." },
  { t: 80.5, title: "Social & images", text: "Social shows how your link will look, before anyone shares it. Images puts all sixty-five pictures in one gallery, and flags the heavy ones, missing alt text and old formats." },
  { t: 93.2, title: "Content & schema", text: "Content finds the topics you really write about, and pages that compete with each other. Schema lists the structured data that search engines can read." },
  { t: 103.7, title: "Speed & accessibility", text: "Performance is measured, never guessed. One click weighs the homepage. Almost thirty-two megabytes, and nearly all of it is images. Another click runs an accessibility scan." },
  { t: 116.4, title: "Security & AI readiness", text: "Security checks your headers, HTTPS and DNS records. And AI Readiness shows which AI crawlers are allowed to read you." },
  { t: 126.6, title: "Automatic fixes", text: "Now, the best part. Crawlora writes the fixes for you. Better titles and descriptions. Structured data. A sitemap. A guide for AI crawlers. Even Next.js code. All ready to copy." },
  { t: 141.8, title: "Export, compare, history", text: "Export the report as a PDF, a spreadsheet, JSON or Markdown. Compare up to five sites, side by side. Then audit again, and History shows what got fixed, and what's new." },
  { t: 155, title: "Settings & shortcuts", text: "Press Ctrl K to jump anywhere. Tune the crawl in Settings. Work in the dark, or in the light." },
  { t: 162.4, title: "For developers", text: "Developers can run the same audit from the terminal, in GitHub Actions, or through MCP." },
  { t: 170, title: "Your turn", text: "It's free, it's open source, and your audits stay in your browser. Enter a URL. Understand everything. Fix everything." },
];

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
