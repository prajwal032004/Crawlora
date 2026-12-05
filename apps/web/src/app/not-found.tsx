import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-6 py-28 text-center">
      <div className="doodle text-[120px] leading-none text-accent">404</div>
      <h1 className="display mt-4 text-3xl text-fg">This page wandered off</h1>
      <p className="scribble mt-1 text-xl">even we have broken links sometimes</p>
      <Link href="/" className="mt-8 inline-flex h-10 items-center rounded-lg bg-fg px-4 text-sm font-medium text-bg">
        Audit a website
      </Link>
    </div>
  );
}
