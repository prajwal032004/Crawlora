/**
 * "Red pen" showcase: a mock web page marked up by hand, the way Crawlora marks up a real site.
 * Pure server markup + CSS; pins and notes are numbered so it reads the same on mobile and desktop.
 */
const NOTES = [
  { n: 1, note: "title is way too long", tag: "Metadata", tone: "bad" },
  { n: 2, note: "this image has no alt text", tag: "Image SEO", tone: "bad" },
  { n: 3, note: "two H1s on one page", tag: "Headings", tone: "warn" },
  { n: 4, note: "no og image for sharing", tag: "Open Graph", tone: "warn" },
  { n: 5, note: "a script blocks rendering", tag: "Performance", tone: "warn" },
] as const;

const TONE = { bad: "var(--bad)", warn: "var(--warn)" } as const;

function Pin({ n, tone, className }: { n: number; tone: keyof typeof TONE; className: string }) {
  return (
    <span
      className={`absolute z-10 flex h-6 w-6 items-center justify-center rounded-full font-mono text-[11px] font-bold text-white shadow-md ring-2 ring-[var(--bg-elev)] ${className}`}
      style={{ background: TONE[tone] }}
      aria-hidden
    >
      {n}
    </span>
  );
}

export function MarkedPage() {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-12">
      {/* Mock page */}
      <div className="relative lg:col-span-7" aria-hidden>
        <div className="card relative overflow-hidden rotate-[-1deg] transition-transform duration-500 hover:rotate-0">
          <div className="flex items-center gap-1.5 border-b border-line px-4 py-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
            <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
            <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
            <span className="relative ml-3 flex h-6 flex-1 items-center rounded-md bg-sunken px-2.5 font-mono text-[11px] text-subtle">
              yourwebsite.com
              <Pin n={1} tone="bad" className="-right-2 -top-2" />
            </span>
          </div>
          <div className="space-y-5 p-5 sm:p-7">
            <div className="flex items-center justify-between">
              <span className="h-5 w-20 rounded-md bg-accent/70" />
              <span className="hidden gap-3 sm:flex">
                <span className="h-2 w-10 rounded bg-line-strong" />
                <span className="h-2 w-10 rounded bg-line-strong" />
                <span className="h-2 w-10 rounded bg-line-strong" />
              </span>
            </div>
            <div className="grid grid-cols-5 items-center gap-5">
              <div className="col-span-3 space-y-3">
                <div className="relative">
                  <span className="block h-4 w-[92%] rounded bg-fg/80" />
                  <span className="mt-2 block h-4 w-[70%] rounded bg-fg/80" />
                  {/* hand-drawn squiggle under the heading */}
                  <svg viewBox="0 0 200 12" className="draw absolute -bottom-3 left-0 h-3 w-[75%]" fill="none" preserveAspectRatio="none">
                    <path d="M2 7 C 20 2, 35 11, 55 6 S 90 2, 110 7 S 150 11, 170 5 S 192 7, 198 6" stroke="var(--warn)" strokeWidth="2.5" strokeLinecap="round" pathLength="1" />
                  </svg>
                  <Pin n={3} tone="warn" className="-left-3 -top-3" />
                </div>
                <div className="space-y-1.5 pt-2">
                  <span className="block h-2 w-full rounded bg-line-strong" />
                  <span className="block h-2 w-[94%] rounded bg-line-strong" />
                  <span className="block h-2 w-[80%] rounded bg-line-strong" />
                </div>
                <span className="relative inline-block h-8 w-24 rounded-lg bg-fg">
                  <Pin n={5} tone="warn" className="-right-3 -top-3" />
                </span>
              </div>
              <div className="relative col-span-2">
                <div className="aspect-[4/5] rounded-xl bg-gradient-to-br from-[#8b5cf6] via-[#6366f1] to-[#22d3ee] opacity-80" />
                {/* hand-drawn circle around the image */}
                <svg viewBox="0 0 120 150" className="draw absolute -inset-3 h-[calc(100%+24px)] w-[calc(100%+24px)]" fill="none" preserveAspectRatio="none">
                  <path d="M60 6 C 100 4, 116 30, 114 74 C 113 118, 96 146, 58 144 C 20 142, 5 116, 6 72 C 7 30, 24 8, 66 9" stroke="var(--bad)" strokeWidth="2.5" strokeLinecap="round" pathLength="1" />
                </svg>
                <Pin n={2} tone="bad" className="-right-2 -top-2" />
              </div>
            </div>
            <div className="relative flex items-center justify-between border-t border-line pt-4">
              <span className="h-2 w-28 rounded bg-line-strong" />
              <span className="flex gap-2">
                <span className="h-6 w-6 rounded-md border border-dashed border-line-strong" />
                <span className="h-6 w-6 rounded-md border border-dashed border-line-strong" />
              </span>
              <Pin n={4} tone="warn" className="-top-3 right-16" />
            </div>
          </div>
        </div>
        <span className="scribble absolute -bottom-9 left-2 rotate-[-3deg] text-xl text-accent sm:-bottom-10 sm:text-2xl">marked by Crawlora</span>
      </div>

      {/* Handwritten notes */}
      <div className="lg:col-span-5">
        <ol className="space-y-3">
          {NOTES.map((x) => (
            <li key={x.n} className="flex items-start gap-3">
              <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold text-white" style={{ background: TONE[x.tone] }}>
                {x.n}
              </span>
              <div className="min-w-0">
                <p className="scribble text-[22px] leading-tight text-fg sm:text-2xl" style={{ color: "var(--fg)" }}>
                  {x.note}
                </p>
                <p className="mt-0.5 text-[12px] text-muted">
                  {x.tag} · evidence, fix &amp; how to verify included
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
