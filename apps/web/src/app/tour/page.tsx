import type { Metadata } from "next";
import { Tour } from "@/components/home/tour";
import { UrlForm } from "@/components/url-form";
import { pageMeta } from "@/lib/seo";
import { CHAPTERS, clock, tour } from "@/lib/tour";
import { site } from "@/site.config";

const pageUrl = `${site.url}${tour.path}`;
const base = pageMeta({ path: tour.path, title: "Free SEO audit video: a real website in 3 minutes", description: "Watch a free SEO audit of a real website in 3 minutes: crawl, score, technical issues, speed, schema and copy-ready fixes. With chapters and transcript." });
const thumbnail = { url: tour.thumbnail, width: 1280, height: 720, alt: `${tour.title}, with ${site.name}`, type: "image/jpeg" };

export const metadata: Metadata = {
  ...base,
  openGraph: {
    ...base.openGraph,
    type: "video.other",
    images: [thumbnail],
    videos: [{ url: `${site.url}${tour.file}`, secureUrl: `${site.url}${tour.file}`, type: "video/mp4", width: 1920, height: 1080 }],
  },
  twitter: { ...base.twitter, images: [thumbnail] },
};

/** The watch page: video search results need a page whose main content is the video. */
function JsonLd() {
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "VideoObject",
        "@id": `${pageUrl}#video`,
        name: tour.title,
        description: tour.description,
        thumbnailUrl: [`${site.url}${tour.thumbnail}`, `${site.url}${tour.poster}`],
        contentUrl: `${site.url}${tour.file}`,
        uploadDate: tour.published,
        duration: tour.isoDuration,
        inLanguage: "en",
        isFamilyFriendly: true,
        mainEntityOfPage: pageUrl,
        transcript: CHAPTERS.map((c) => c.text).join(" "),
        author: { "@type": "Person", name: site.author, url: site.authorUrl },
        publisher: { "@type": "Organization", "@id": `${site.url}/#organization`, name: site.name, url: `${site.url}/`, logo: { "@type": "ImageObject", url: `${site.url}/icon-512.png` } },
        hasPart: CHAPTERS.map((c, i) => ({
          "@type": "Clip",
          name: c.title,
          startOffset: Math.floor(c.t),
          endOffset: Math.floor(CHAPTERS[i + 1]?.t ?? tour.seconds),
          url: `${pageUrl}?t=${Math.floor(c.t)}`,
        })),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: site.name, item: `${site.url}/` },
          { "@type": "ListItem", position: 2, name: "Video tour", item: pageUrl },
        ],
      },
    ],
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

export default function TourPage() {
  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-24 pt-10 sm:px-6 sm:pt-12">
      <JsonLd />
      <h1 className="display text-[34px] leading-tight text-fg sm:text-5xl">{tour.title}</h1>
      <p className="mb-8 mt-3 max-w-2xl text-muted">{site.name} crawls a real portfolio, finds what is holding it back, and writes the fixes. Every result you see is from that audit.</p>
      <Tour />

      <section className="mt-16 max-w-3xl" aria-labelledby="transcript-heading">
        <h2 id="transcript-heading" className="display text-3xl text-fg sm:text-4xl">Video transcript</h2>
        <div className="mt-6 space-y-6">
          {CHAPTERS.map((c) => (
            <div key={c.t}>
              <h3 className="text-[15px] font-semibold text-fg">
                {/* Plain link: a full load lets the player start at ?t= */}
                <a href={`${tour.path}?t=${Math.floor(c.t)}`} rel="nofollow" className="hover:text-accent">
                  <span className="mr-3 font-mono text-[13px] font-normal text-accent">{clock(c.t)}</span>
                  {c.title}
                </a>
              </h3>
              <p className="mt-1 leading-relaxed text-muted">{c.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-16 max-w-2xl" aria-labelledby="try-heading">
        <h2 id="try-heading" className="display mb-5 text-3xl text-fg sm:text-4xl">Now try it on your site</h2>
        <UrlForm />
      </section>
    </div>
  );
}
