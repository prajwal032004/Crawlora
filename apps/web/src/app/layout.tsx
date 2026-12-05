import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Chewy, Rubik_Doodle_Shadow } from "next/font/google";
import { Providers } from "@/components/providers";
import { SiteHeader } from "@/components/site-header";
import { site } from "@/site.config";
import "./globals.css";

// Self-hosted at build time by next/font: no render-blocking request to Google, no layout shift.
const chewy = Chewy({ weight: "400", subsets: ["latin"], display: "swap", variable: "--font-chewy" });
const doodle = Rubik_Doodle_Shadow({ weight: "400", subsets: ["latin"], display: "swap", variable: "--font-rubik-doodle", preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name} — ${site.tagline}`, template: `%s · ${site.name}` },
  description: site.description,
  applicationName: site.name,
  keywords: [...site.keywords],
  authors: [{ name: `${site.name} contributors` }],
  creator: site.name,
  category: "technology",
  alternates: { canonical: "/" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  openGraph: {
    type: "website",
    siteName: site.name,
    locale: site.locale,
    url: "/",
    title: `${site.name} — ${site.tagline}`,
    description: site.shortDescription,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: `${site.name} — ${site.headline}`, type: "image/png" }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${site.name} — ${site.tagline}`,
    description: site.shortDescription,
    images: [{ url: "/og.png", alt: `${site.name} — ${site.headline}` }],
  },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }], apple: "/apple-icon.png" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafb" },
    { media: "(prefers-color-scheme: dark)", color: "#141418" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable} ${chewy.variable} ${doodle.variable}`}>
      <head>
        {/* Preload the custom handwritten face used in the header wordmark */}
        <link rel="preload" href="/fonts/MyCustomFont.woff" as="font" type="font/woff" crossOrigin="anonymous" />
      </head>
      <body className="min-h-dvh">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-elev focus:px-3 focus:py-2">
          Skip to content
        </a>
        <Providers>
          <SiteHeader />
          <main id="main">{children}</main>
        </Providers>
      </body>
    </html>
  );
}
