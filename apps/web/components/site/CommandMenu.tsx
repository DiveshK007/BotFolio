"use client";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { DUR, EASE_OUT } from "@/components/motion/tokens";
import { useMotionOK } from "@/components/motion/useMotionOK";
import { notifyPrefs, sfx } from "@/components/site/fx";
import glass from "@/components/site/glass.module.css";
import nav from "@/components/site/Nav.module.css";
import { NAV_LINKS } from "@/components/site/NavMenu";
import { nextTheme, setTheme, useTheme } from "@/components/site/ThemeToggle";

export type Command = { id: string; group: "Pages" | "Actions"; label: string; hint: string; keywords?: string; run: () => void };

/** Case-insensitive match on label, hint and keywords. Order is kept, so groups stay together. */
export function filterCommands(items: Command[], query: string): Command[] {
  const q = query.trim().toLowerCase();
  return q ? items.filter((c) => `${c.label} ${c.hint} ${c.keywords ?? ""}`.toLowerCase().includes(q)) : items;
}

const KEYWORDS: Record<string, string> = { "/#arena": "race home bots", "/leaderboards": "ranking top", "/dex": "browse bots", "/proof": "oracle contracts verify", "/judges": "tour", "/developers": "api mcp docs" };
const PAGES: readonly (readonly [string, string])[] = [...NAV_LINKS, ["/about", "About"], ["/safety", "AI safety"], ["/me", "My bot"], ["/create", "Make my bot"]];

// Same keys and attributes as the footer switches in components/site/fx.tsx (SiteControls) and the head script in lib/site/scripts.ts.
const html = () => document.documentElement;
const flipMotion = () => {
  const v = html().dataset.motion !== "reduce";
  if (v) html().dataset.motion = "reduce"; else delete html().dataset.motion;
  try { localStorage.setItem("bf-motion", v ? "1" : "0"); } catch { /* storage blocked */ }
  notifyPrefs();
};
const soundOn = () => { try { return localStorage.getItem("bf-sound") === "1"; } catch { return false; } };
const flipSound = () => {
  const v = !soundOn();
  try { localStorage.setItem("bf-sound", v ? "1" : "0"); } catch { /* storage blocked */ }
  notifyPrefs();
  if (v) setTimeout(() => sfx("blip"), 0);
};

/** Cmd/Ctrl+K palette. The parent owns `open` and the global shortcut; this renders the modal. */
export function CommandMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ok = useMotionOK();
  const pending = useRef<(() => void) | null>(null); // actions that repaint the page wait for the panel to finish leaving
  return (
    <AnimatePresence onExitComplete={() => { const f = pending.current; pending.current = null; f?.(); }}>
      {open && <Palette ok={ok} onClose={onClose} pending={pending} />}
    </AnimatePresence>
  );
}

function Palette({ ok, onClose, pending }: { ok: boolean; onClose: () => void; pending: { current: (() => void) | null } }) {
  const router = useRouter();
  const theme = useTheme();
  const uid = useId();
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  // The menu mounts on open, so a one-time read of the page state is current.
  const [state] = useState(() => ({ paused: html().dataset.motion === "reduce", sound: soundOn() }));

  const close = () => { onClose(); opener.current?.focus(); };

  const items = useMemo<Command[]>(() => {
    const defer = (f: () => void) => () => { pending.current = f; };
    return [
      ...PAGES.map(([href, label]): Command => ({ id: `p${href.replace(/\W/g, "")}`, group: "Pages", label, hint: href, keywords: KEYWORDS[href], run: () => router.push(href) })),
      { id: "a-theme", group: "Actions", label: theme === "dark" ? "Switch to light theme" : "Switch to dark theme", hint: theme, keywords: "dark light mode", run: defer(() => setTheme(nextTheme(theme), ok)) },
      { id: "a-motion", group: "Actions", label: state.paused ? "Resume all motion" : "Pause all motion", hint: state.paused ? "paused" : "on", keywords: "animation reduce", run: defer(flipMotion) },
      { id: "a-sound", group: "Actions", label: state.sound ? "Turn sound off" : "Turn sound on", hint: state.sound ? "on" : "off", keywords: "audio mute", run: defer(flipSound) },
    ];
  }, [router, theme, ok, state, pending]);

  const shown = filterCommands(items, query);
  const at = Math.min(active, Math.max(shown.length - 1, 0));
  const optId = (c: Command) => `${uid}-${c.id}`;

  useEffect(() => {
    opener.current ??= document.activeElement as HTMLElement | null; // ??= so dev StrictMode's second run does not record the input
    input.current?.focus();
  }, []);

  useEffect(() => { document.getElementById(shown[at] ? optId(shown[at]) : "")?.scrollIntoView({ block: "nearest" }); });

  const run = (c: Command | undefined) => { if (!c) return; close(); c.run(); };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (shown.length) setActive((at + (e.key === "ArrowDown" ? 1 : shown.length - 1)) % shown.length);
    } else if (e.key === "Enter") { e.preventDefault(); run(shown[at]); }
    else if (e.key === "Tab") e.preventDefault(); // the input is the only tab stop in the dialog
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); close(); } // toggle off; preventDefault tells the header's open-only listener to skip this keypress
  };

  const dur = (d: number) => ({ duration: ok ? d : 0, ease: EASE_OUT });
  return (
    <div className="fixed inset-0 z-[var(--z-dialog,80)] flex items-start justify-center px-4 pt-[12vh]">
      <motion.div aria-hidden="true" className="absolute inset-0 bg-night/50 backdrop-blur-[6px]"initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={dur(DUR.fast)} onClick={close} />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${uid}-label`}
        className={`${glass.glass} ${glass.panel} relative w-full max-w-[560px] overflow-hidden rounded-[20px] text-ink shadow-[var(--shadow-lg)]`}
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.98 }}
        transition={dur(DUR.base)}
        onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); close(); } }}
        onMouseDown={(e) => { if (e.target !== input.current) e.preventDefault(); }} // keep focus in the input when clicking rows
      >
        <div className="flex items-center gap-3 border-b border-line px-4 focus-within:shadow-[inset_0_0_0_2px_var(--accent)]">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" focusable="false" className="shrink-0 text-muted"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <label id={`${uid}-label`} htmlFor={`${uid}-input`} className="sr-only">Search pages and actions</label>
          <input
            ref={input}
            id={`${uid}-input`}
            role="combobox"
            aria-expanded={shown.length > 0}
            aria-controls={shown.length ? `${uid}-list` : undefined}
            aria-activedescendant={shown[at] ? optId(shown[at]) : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            placeholder="Search pages and actions"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setActive(0); }}
            onKeyDown={onKeyDown}
            className={`${nav.search} h-12 min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-muted`}
          />
        </div>
        <div id={`${uid}-list`} role="listbox" aria-labelledby={`${uid}-label`} className={shown.length ? "max-h-[min(50vh,360px)] overflow-y-auto p-2" : "hidden"}>
          {(["Pages", "Actions"] as const).map((g) => {
            const rows = shown.filter((c) => c.group === g);
            return rows.length ? (
              <div key={g} role="group" aria-labelledby={`${uid}-g-${g}`}>
                <div id={`${uid}-g-${g}`} className="px-3 pb-1 pt-2 font-mono text-xs text-muted">{g}</div>
                {rows.map((c) => (
                  <div
                    key={c.id}
                    id={optId(c)}
                    role="option"
                    aria-selected={shown[at] === c}
                    onMouseEnter={() => setActive(shown.indexOf(c))}
                    onClick={() => run(c)}
                    className="flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-full px-4 py-2 text-sm font-medium aria-selected:bg-surface-2"
                  >
                    <span>{c.label}</span>
                    <span className="font-mono text-xs font-normal text-muted">{c.hint}</span>
                  </div>
                ))}
              </div>
            ) : null;
          })}
        </div>
        {!shown.length && <p role="status" className="px-5 pb-5 pt-3 text-sm text-muted">No match for &ldquo;{query.trim()}&rdquo;.</p>}
        <p aria-hidden="true" className="hidden border-t border-line px-4 py-2 font-mono text-xs text-muted sm:block">↑ ↓ move · Enter open · Esc close</p>
      </motion.div>
    </div>
  );
}
