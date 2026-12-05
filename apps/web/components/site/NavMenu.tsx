"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef } from "react";
import { useMotionOK } from "@/components/motion/useMotionOK";
import { DUR, EASE_OUT } from "@/components/motion/tokens";
import { Wordmark } from "@/components/site/Wordmark";
import glass from "@/components/site/glass.module.css";

export const NAV_LINKS = [["/#arena", "Arena"], ["/leaderboards", "Leaderboards"], ["/dex", "Bot Dex"], ["/proof", "Proof"], ["/judges", "For judges"], ["/developers", "Developers"]] as const;

/** Mobile full-screen menu. Mounts only while open, so each open locks scroll and moves focus in. */
export function NavMenu({ open, active, onClose, onSearch }: { open: boolean; active: string; onClose: () => void; onSearch?: () => void }) {
  return <AnimatePresence>{open && <Drawer active={active} onClose={onClose} onSearch={onSearch} />}</AnimatePresence>;
}

function Drawer({ active, onClose, onSearch }: { active: string; onClose: () => void; onSearch?: () => void }) {
  const ok = useMotionOK();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const body = document.body;
    const prev = body.style.overflow;
    body.style.overflow = "hidden";
    panel.current?.querySelector<HTMLElement>("button")?.focus();
    return () => { body.style.overflow = prev; };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      const items = panel.current?.querySelectorAll<HTMLElement>("a[href],button");
      if (e.key !== "Tab" || !items?.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const rise = (i: number) => (ok ? { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { delay: i * 0.04, duration: DUR.base, ease: EASE_OUT } } : {});

  return (
    <motion.div
      ref={panel}
      id="site-menu"
      role="dialog"
      aria-modal="true"
      aria-label="Site menu"
      className={`${glass.glass} ${glass.drawer} fixed inset-0 z-[var(--z-drawer,60)] flex flex-col text-ink`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: ok ? DUR.base : 0, ease: EASE_OUT }}
    >
      <div className="mx-auto flex h-16 w-full max-w-(--page-max) items-center justify-between px-(--pad)">
        <Wordmark />
        <button type="button" onClick={onClose} aria-label="Close menu" className="inline-flex size-11 items-center justify-center rounded-full border border-line-2 bg-glass">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false"><path d="M4 4l10 10M14 4L4 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        </button>
      </div>
      <nav aria-label="Site" className="mx-auto flex w-full max-w-(--page-max) flex-1 flex-col px-(--pad) pt-4">
        {onSearch && (
          <motion.div {...rise(0)}>
            <button type="button" onClick={() => { onClose(); onSearch(); }} className="flex min-h-11 w-full items-center gap-3 border-b border-line py-3 text-left text-base text-muted">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              Search pages and actions
            </button>
          </motion.div>
        )}
        {[...NAV_LINKS, ["/me", "My bot"] as const].map(([href, label], i) => (
          <motion.div key={href} {...rise(i + 1)}>
            <Link href={href} onClick={onClose} aria-current={href === active ? "page" : undefined} className="flex min-h-11 items-center justify-between border-b border-line py-3 text-[32px] font-medium leading-tight tracking-[-0.035em] aria-[current=page]:text-accent-ink">
              {label}
            </Link>
          </motion.div>
        ))}
      </nav>
      <p className="mx-auto w-full max-w-(--page-max) px-(--pad) pb-6">
        <span className="inline-flex h-7 items-center rounded-full border border-line-2 px-3 font-mono text-xs">Play money</span>
      </p>
    </motion.div>
  );
}
