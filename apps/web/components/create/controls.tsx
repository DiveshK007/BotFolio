import type { ButtonHTMLAttributes, ReactNode } from "react";
import { DUR, EASE_OUT } from "@/components/motion/tokens";

/** The flat hairline card (DESIGN.md v5): 1 px line, 20 px radius, no shadow. */
export const CARD = "flex flex-col gap-3 rounded-r2 border border-line bg-surface p-6";
/** Section and card titles: display-md. */
export const SECTION_TITLE = "font-display text-[22px] font-medium leading-[1.2] tracking-[-0.012em]";
/** Page title: the display h1 (`.t-h1` in app/globals.css). */
export const PAGE_TITLE = "t-h1";
/** The one primary action per view: a 48 px ink pill, paper text, mono-caps label. Also for links styled as buttons. */
export const PRIMARY =
  "inline-flex h-12 w-full items-center justify-center rounded-full bg-ink px-6 font-mono text-[13px] font-medium uppercase tracking-[0.06em] text-paper transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60";
/** Links that look like the primary button: full width on phones, content width from sm. */
export const PRIMARY_LINK = `${PRIMARY} sm:w-auto sm:self-start sm:px-8`;
/** Secondary button: a 1 px line-2 pill, transparent, mono-caps label. */
export const GHOST =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line-2 bg-transparent px-5 font-mono text-[13px] uppercase tracking-[0.06em] transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-60";
/** Hairline badge pill, mono 12 px. */
export const CHIP = "inline-flex items-center rounded-full border border-line-2 px-2.5 py-0.5 font-mono text-xs";
/** Text action (not a button): sentence case, 44 px tap height. */
export const TEXT_ACTION = "inline-flex min-h-11 items-center font-medium text-accent-ink underline-offset-4 hover:underline";

export function PrimaryButton(props: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "type">) {
  return <button type="button" className={PRIMARY} {...props} />;
}

/** Enter/exit for a swapped block: 280 ms ease-out, 8 px travel. Reduced motion renders the final state at once. */
export function fadeProps(ok: boolean) {
  return {
    initial: ok ? { opacity: 0, y: 8 } : false,
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: 8 },
    transition: { duration: ok ? DUR.base : 0, ease: EASE_OUT },
  };
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-r2 border border-down p-3 text-sm text-down [overflow-wrap:anywhere]">
      {children}
    </p>
  );
}
