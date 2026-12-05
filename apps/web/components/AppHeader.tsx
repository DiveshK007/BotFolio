"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useMotionValueEvent, useScroll } from "framer-motion";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useMotionOK } from "@/components/motion/useMotionOK";
import { DUR, EASE_OUT } from "@/components/motion/tokens";
import { CommandMenu } from "@/components/site/CommandMenu";
import s from "@/components/site/Nav.module.css";
import { NAV_LINKS, NavMenu } from "@/components/site/NavMenu";
import { ThemeToggle } from "@/components/site/ThemeToggle";
import { Wordmark } from "@/components/site/Wordmark";

const NAV_H = 64;

/** Each letter carries a copy of itself one line below (text-shadow); on hover the row rolls up, letter after letter. Decorative: the link keeps its text in a sr-only span. */
function Roll({ text }: { text: string }) {
  return (
    <span className={s.roll} aria-hidden="true">
      {[...text].map((c, i) => (
        <span key={i} style={{ "--i": i } as CSSProperties}>{c === " " ? "\u00a0" : c}</span>
      ))}
    </span>
  );
}

/** The one site nav. `tone="night"` sits over a dark hero until the page scrolls past it. A page can mark its hero with `data-nav-hero`. */
export function AppHeader({ current, tone = "light" }: { current?: string; tone?: "light" | "night" }) {
  const path = usePathname();
  const here = current ?? path;
  const isActive = (href: string) => (href === "/#arena" ? here === "/" || here === "/#arena" : here === href || here.startsWith(`${href}/`));
  const activeHref = NAV_LINKS.find(([href]) => isActive(href))?.[0] ?? "";

  const [hover, setHover] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [pastHero, setPastHero] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const barRef = useRef<HTMLElement>(null);
  const ok = useMotionOK();
  const { scrollY } = useScroll();

  const measure = useCallback((y: number) => {
    setScrolled(y > 8);
    const hero = tone === "night" ? document.querySelector("[data-nav-hero], main .hero, main .bf > :first-child") : null;
    setPastHero(hero ? hero.getBoundingClientRect().bottom <= NAV_H : y > NAV_H);
  }, [tone]);
  useMotionValueEvent(scrollY, "change", measure);
  // Pages that mount already scrolled (back/forward, #hash) need one measurement; the timer keeps the state update out of the effect body.
  useEffect(() => { const id = setTimeout(() => measure(scrollY.get()), 0); return () => clearTimeout(id); }, [measure, scrollY]);

  // Cmd/Ctrl+K from anywhere, even inside a text field. It is a chord, so it never types a character. The open menu handles its own toggle-off and marks the event handled.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "k" || menuOpen) return;
      e.preventDefault();
      setCmdOpen(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  // Bar height only: the ticker scrolls away, so counting it would leave a gap under the sticky bar.
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const root = document.documentElement;
    const sync = () => root.style.setProperty("--header-h", `${Math.round(bar.offsetHeight)}px`);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(bar);
    return () => { ro.disconnect(); root.style.removeProperty("--header-h"); };
  }, []);

  const dark = tone === "night" && !pastHero;
  const pillAt = hover ?? activeHref;
  const closeMenu = () => { setMenuOpen(false); menuBtn.current?.focus(); };

  return (
    <>
      <header ref={barRef} className={s.bar} data-dark={dark ? "true" : "false"}>
        <div aria-hidden="true" className={s.fill} data-on={scrolled && !dark ? "true" : "false"} />
        <div className="relative mx-auto grid h-16 w-full grid-cols-[1fr_auto] items-center gap-4 px-4 md:px-8 min-[980px]:grid-cols-[1fr_auto_1fr]">
          <Link href="/" aria-label="BotFolio home" className={`${s.chip} ${s.mark} justify-self-start`}>
            <Wordmark compact />
          </Link>
          <div className={s.pill}>
            <nav aria-label="Primary" onMouseLeave={() => setHover(null)}>
              <ul className={s.links}>
                {NAV_LINKS.map(([href, label]) => (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={href === activeHref ? "page" : undefined}
                      onMouseEnter={() => setHover(href)}
                      onFocus={() => setHover(href)}
                      onBlur={() => setHover(null)}
                      className={s.link}
                    >
                      {pillAt === href && (
                        <motion.span
                          layoutId="nav-pill"
                          aria-hidden="true"
                          className={s.hl}
                          style={{ borderRadius: 999 }}
                          transition={{ duration: ok ? DUR.base : 0, ease: EASE_OUT }}
                        />
                      )}
                      <span className={s.sr}>{label}</span>
                      <span className={s.label} aria-hidden="true"><Roll text={label} /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <button type="button" className={s.cmd} aria-label="Open command menu" aria-keyshortcuts="Control+K Meta+K" aria-haspopup="dialog" aria-expanded={cmdOpen} onClick={() => setCmdOpen(true)}>
              <kbd className={s.kbd} aria-hidden="true">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" focusable="false"><path d="M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3" /></svg>
              </kbd>
            </button>
          </div>
          <div className="flex items-center justify-self-end gap-2 min-[980px]:gap-3">
            <Link href="/me" className={s.text}>My bot</Link>
            <span className={s.play}>Play money</span>
            <ThemeToggle />
            <button
              ref={menuBtn}
              type="button"
              aria-label="Menu"
              aria-expanded={menuOpen}
              aria-controls="site-menu"
              onClick={() => setMenuOpen(true)}
              className={`${s.chip} ${s.round} ${s.burger}`}
            >
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false"><path d="M2 6h14M2 12h14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
            </button>
          </div>
        </div>
      </header>
      <NavMenu open={menuOpen} active={activeHref} onClose={closeMenu} onSearch={() => setCmdOpen(true)} />
      <CommandMenu open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </>
  );
}
