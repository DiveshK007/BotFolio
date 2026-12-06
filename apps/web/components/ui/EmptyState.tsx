import Link from "next/link";
import Image from "next/image";
import type { ReactNode } from "react";
import { claySprite } from "@/lib/site/clay";

type PrimaryAction = { label: string } & ({ href: string } | { onClick: () => void });
const PRIMARY = "inline-flex min-h-12 max-w-full items-center justify-center rounded-full bg-ink px-6 py-2 text-center font-mono text-[13px] font-medium uppercase tracking-[0.06em] text-paper hover:opacity-90";

export function EmptyStateMascot() {
  const sprite = claySprite("botfolio", "botfolio");
  return sprite ? <Image src={sprite} alt="" width={112} height={112} className="size-24 shrink-0 object-contain sm:size-28" /> : null;
}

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
  mascot = false,
  role,
}: {
  title: string;
  children: ReactNode;
  action?: PrimaryAction;
  link?: { href: string; label: string };
  heading?: "h1" | "h2";
  mascot?: boolean;
  role?: "status";
}) {
  const Heading = heading;
  const page = heading === "h1";
  return (
    <section role={role} className={`flex w-full flex-col ${page ? "py-10 md:py-20" : mascot ? "py-4 md:py-6" : "py-12 md:py-16"}`}>
      <div className={`flex flex-col items-start gap-4 ${page ? "max-w-5xl" : "max-w-2xl rounded-r2 border border-line bg-surface p-6 md:p-8"} ${mascot ? "sm:flex-row sm:items-center sm:gap-6" : ""}`}>
        {mascot && <EmptyStateMascot />}
        <div className={`flex min-w-0 flex-col ${page ? "gap-6" : "gap-4"}`}>
          <Heading className={page ? "t-h1" : "font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em]"}>{title}</Heading>
          <div className={`text-muted [&_p]:max-w-[64ch] ${page ? "text-[18px] leading-normal" : ""}`}>{children}</div>
          {(action || link) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2">
              {action && ("href" in action
                ? <Link href={action.href} className={PRIMARY}>{action.label}</Link>
                : <button type="button" onClick={action.onClick} className={PRIMARY}>{action.label}</button>)}
              {link && (
                <Link href={link.href} className="inline-flex min-h-11 items-center font-medium text-accent-ink underline-offset-4 hover:underline">
                  {link.label}
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
