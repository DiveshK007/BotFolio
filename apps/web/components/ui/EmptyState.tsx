import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Empty and dead-end states (DESIGN.md): one hairline card in the 1280 container, one ink primary action,
 * an optional quiet link. The min-height keeps the footer wordmark below the first screen.
 * Use `heading="h1"` when this is the page's main content.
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
  return (
    <section
      className="mx-auto flex w-full max-w-[1280px] flex-col justify-center px-4 py-12 md:px-8"
      style={{ minHeight: "calc(100svh - 360px)" }}
    >
      <div className="flex max-w-2xl flex-col gap-4 rounded-r2 border border-line bg-surface p-6 md:p-8">
        <Heading className="font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em]">{title}</Heading>
        <div className="text-muted [&_p]:max-w-[64ch]">{children}</div>
        {(action || link) && (
          <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2">
            {action && (
              <Link
                href={action.href}
                className="inline-flex h-11 items-center justify-center rounded-r2 bg-ink px-6 font-mono text-[13px] font-medium uppercase tracking-[0.06em] text-paper hover:opacity-90"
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
