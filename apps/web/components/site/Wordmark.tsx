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

/** Giant footer wordmark. Decorative; the footer clips its bottom edge. */
export function WordmarkBanner({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none select-none overflow-hidden whitespace-nowrap font-display font-medium text-surface-2 ${className}`}>
      <span className="block text-center text-[28vw] leading-[.8] tracking-[-0.06em]">BotFolio</span>
    </div>
  );
}
