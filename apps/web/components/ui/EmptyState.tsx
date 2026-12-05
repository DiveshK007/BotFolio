import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Empty and dead-end states (DESIGN.md): one ink primary action, an optional quiet link.
 * `heading="h1"` (the page's main content, e.g. 404s): the page pattern, a display h1 and a lede on paper, no box.
 * `heading="h2"` (a state inside a page): one hairline card.
 * The caller's <main> provides the container; its min-height (app/globals.css) keeps the footer from jumping.
 */
export function EmptyState({
  title,
  children,
  action,
  link,
  heading = "h2",
}: {
  title: string;
  children: ReactNode;
  action?: { href: string; label: string };
  link?: { href: string; label: string };
  heading?: "h1" | "h2";
}) {
  const Heading = heading;
  const page = heading === "h1";
  return (
    <section className={`flex w-full flex-col ${page ? "py-10 md:py-20" : "py-12 md:py-16"}`}>
      <div className={page ? "flex max-w-5xl flex-col gap-6" : "flex max-w-2xl flex-col gap-4 rounded-r2 border border-line bg-surface p-6 md:p-8"}>
        <Heading className={page ? "t-h1" : "font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em]"}>{title}</Heading>
        <div className={`text-muted [&_p]:max-w-[64ch] ${page ? "text-[18px] leading-normal" : ""}`}>{children}</div>
        {(action || link) && (
          <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2">
            {action && (
              <Link
                href={action.href}
                className="inline-flex min-h-12 items-center justify-center rounded-full bg-ink px-6 font-mono text-[13px] font-medium uppercase tracking-[0.06em] text-paper hover:opacity-90"
              >
                {action.label}
              </Link>
            )}
            {link && (
              <Link href={link.href} className="inline-flex min-h-11 items-center font-medium text-accent-ink underline-offset-4 hover:underline">
                {link.label}
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
