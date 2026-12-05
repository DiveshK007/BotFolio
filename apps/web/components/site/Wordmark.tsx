import { BotHead } from "@/components/BotHead";

/** Inline wordmark for the nav: the bot-head mark and the name, in the surrounding text colour. `compact` is the 14 px version inside the header chip. */
export function Wordmark({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display font-medium ${compact ? "text-[14px] tracking-normal" : "text-[17px] tracking-[-0.02em]"} ${className}`}>
      <BotHead size={compact ? 20 : 24} />
      BotFolio
    </span>
  );
}

/**
 * Giant footer wordmark. Decorative; the footer clips its bottom edge.
 * Crop: the box is 0.54em tall at 28vw, i.e. 75% of the cap height (0.72em) shows and a straight cut takes the rest.
 * Metrics for Geist 500 (measured): baseline sits 0.85em below the line-box top at line-height 1, caps are 0.72em tall,
 * so the -0.13em margin puts the cap top on the box top. Sizing is in em, so 1024, 1440 and 390 crop the same way.
 */
export function WordmarkBanner({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none select-none overflow-hidden whitespace-nowrap font-display font-medium text-line-solid text-[28vw] h-[0.54em] ${className}`}>
      <span className="-mt-[0.13em] block text-center leading-none tracking-[-0.06em]">BotFolio</span>
    </div>
  );
}
