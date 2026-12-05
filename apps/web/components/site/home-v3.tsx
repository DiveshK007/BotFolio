"use client";
/** Home v3: DailyCall practice (real oracle), BotOfWeek, WatchParty. The hero composer lives in components/landing. */
import Image from "next/image";
import Link from "next/link";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { botSeed } from "@/lib/dna";
import { claySprite } from "@/lib/site/clay";
import { DnaBot } from "./DnaBot";
import { sfx, track } from "./fx";
import { PriceAge } from "./ui";

/* ---------- next decision slot (09/13/17/21 IST) ---------- */
export function nextSlot(now = new Date()) {
  const ist = new Date(now.getTime() + (330 + now.getTimezoneOffset()) * 60000);
  for (const h of [9, 13, 17, 21]) { const t = new Date(ist); t.setHours(h, 0, 0, 0); if (t > ist) return { ms: +t - +ist, at: new Date(now.getTime() + (+t - +ist)), label: `${String(h).padStart(2, "0")}:00 IST` }; }
  const t = new Date(ist); t.setDate(t.getDate() + 1); t.setHours(9, 0, 0, 0);
  return { ms: +t - +ist, at: new Date(now.getTime() + (+t - +ist)), label: "09:00 IST" };
}

/* ---------- Daily Call practice: real oracle prices, local only ---------- */
interface Btc { price: number; roundId: string; updatedAt: string }
interface Pick { pick: "up" | "down"; bot: "up" | "down"; price: number; roundId: string; settleAt: string; result?: { dir: "up" | "down"; pct: string; price: number; roundId: string } }
const KEY = "bf-dc-v1";
export function DailyCall() {
  const [btc, setBtc] = useState<Btc | null | "error">(null); const [p, setP] = useState<Pick | null>(null); const [streak, setStreak] = useState(0); const [now, setNow] = useState(() => Date.now()); const [quiet, setQuiet] = useState(false);
  const load = async () => { try { const r = await fetch("/api/site/btc", { cache: "no-store" }); if (!r.ok) throw new Error(); const j = (await r.json()) as Btc; setBtc(j); return j; } catch { setBtc("error"); return null; } };
  useEffect(() => { const first = setTimeout(() => { void load(); try { const s = JSON.parse(localStorage.getItem(KEY) || "{}"); if (s.p) setP(s.p); if (s.streak) setStreak(s.streak); } catch { /* none */ } }, 0); const id = setInterval(() => setNow(Date.now()), 1000); return () => { clearTimeout(first); clearInterval(id); }; }, []);
  const save = (np: Pick | null, ns = streak) => { setP(np); setStreak(ns); setQuiet(false); try { localStorage.setItem(KEY, JSON.stringify({ p: np, streak: ns })); } catch { /* storage blocked */ } };
  const choose = (pick: "up" | "down") => {
    if (!btc || btc === "error") return; const slot = nextSlot();
    save({ pick, bot: (slot.label.charCodeAt(0) + slot.label.charCodeAt(1)) % 2 ? "up" : "down", price: btc.price, roundId: btc.roundId, settleAt: slot.at.toISOString() });
    sfx("blip"); track("dc_pick", { pick });
  };
  const settle = async () => {
    if (!p) return; const j = await load(); if (!j) return;
    if (j.roundId === p.roundId) return setQuiet(true); // no new round yet: keep waiting, never guess, but say so
    const dir = j.price >= p.price ? "up" : "down", won = p.pick === dir;
    save({ ...p, result: { dir, pct: (((j.price - p.price) / p.price) * 100).toFixed(2), price: j.price, roundId: j.roundId } }, won ? streak + 1 : 0);
    sfx(won ? "win" : "sad");
  };
  const due = p && !p.result && now >= Date.parse(p.settleAt);
  const left = p && !p.result ? Math.max(0, Date.parse(p.settleAt) - now) : 0;
  const hms = (ms: number) => { const s = Math.floor(ms / 1000); return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map(n => String(n).padStart(2, "0")).join(":"); };
  const arrow = (d: "up" | "down") => (d === "up" ? "▲ UP" : "▼ DOWN");
  const pressed = (d: "up" | "down") => p?.pick === d && !p.result;
  const pick = (d: "up" | "down") => `flex h-14 items-center justify-center gap-2 rounded-full border font-mono text-[13px] uppercase tracking-[.06em] transition-colors duration-[160ms] disabled:cursor-not-allowed disabled:opacity-45 ${pressed(d) ? (d === "up" ? "border-up bg-up text-paper" : "border-down bg-down text-paper") : `border-line-2 bg-transparent hover:border-ink ${d === "up" ? "text-up" : "text-down"}`}`;
  return (
    <div className="rounded-r2 border border-line bg-surface p-6 md:p-7">
      <div className="flex items-center justify-between border-b border-line pb-3 font-mono text-[12px] uppercase tracking-[.06em] text-muted"><span>Daily call · BTC · practice</span><span>Streak {streak}</span></div>
      <div className="min-h-[136px] py-5 text-base leading-relaxed" aria-live="polite">
        {btc === null && <p>Reading QIE&apos;s BTC feed…</p>}
        {btc === "error" && <p>Can&apos;t reach QIE&apos;s oracle right now, so no call. Try again in a bit.</p>}
        {btc && btc !== "error" && !p && <BtcPrompt btc={btc} now={now}>Up or down by the next call?</BtcPrompt>}
        {p && !p.result && <><p>You: <b>{arrow(p.pick)}</b> · Bot: <b>{arrow(p.bot)}</b> · from ${p.price.toLocaleString("en-US", { maximumFractionDigits: 2 })}</p>
          {due ? <button className="btn sm" type="button" onClick={settle} style={{ marginTop: 8 }}>Check the oracle</button> : <p className="small">Settles in {hms(left)} against QIE&apos;s oracle.</p>}
          {quiet && btc && btc !== "error" && <BtcPrompt btc={btc} now={now}>No new round since your call, so no result yet. Check again in a few minutes.</BtcPrompt>}</>}
        {p?.result && <><p>BTC went <b className={p.result.dir === "up" ? "up" : "down"}>{p.result.dir === "up" ? "▲" : "▼"} {p.result.pct}%</b> (round {p.result.roundId})</p>
          <p><b>{p.pick === p.result.dir && p.bot !== p.result.dir ? "You beat the bot." : p.bot === p.result.dir && p.pick !== p.result.dir ? "The bot got you this time." : p.pick === p.result.dir ? "You both called it." : "You both missed."}</b></p>
          <button className="btn sm" type="button" onClick={() => save(null)} style={{ marginTop: 8 }}>New call</button></>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <button className={pick("up")} type="button" disabled={!!p && !p.result} aria-pressed={pressed("up")} onClick={() => choose("up")}><ArrowGlyph dir="up" />UP</button>
        <button className={pick("down")} type="button" disabled={!!p && !p.result} aria-pressed={pressed("down")} onClick={() => choose("down")}><ArrowGlyph dir="down" />DOWN</button>
      </div>
    </div>
  );
}

/** Inline arrow for the call buttons (DESIGN.md: no ▲▼ glyphs or emoji in buttons). */
function ArrowGlyph({ dir }: { dir: "up" | "down" }) {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className="shrink-0">
      <path d={dir === "up" ? "M8 13V3M3.5 7.5 8 3l4.5 4.5" : "M8 3v10M3.5 8.5 8 13l4.5-4.5"} />
    </svg>
  );
}

/** QIE's BTC price with its age (SPEC §5.7), so a quiet feed reads "Holding — price too old" (#89). */
export function BtcPrompt({ btc, now, children }: { btc: Btc; now: number; children?: ReactNode }) {
  return <p><b>BTC is ${btc.price.toLocaleString("en-US", { maximumFractionDigits: 2 })}</b> (oracle round {btc.roundId}, <PriceAge asset="BTC" ageMin={(now - Date.parse(btc.updatedAt)) / 60_000} />). {children}</p>;
}

/* ---------- Bot of the Week ---------- */
export function BotOfWeek({ id, name, dnaSeed, line, stat, example, href }: { id: string | number; name: string; dnaSeed?: string | null; line: string; stat: string; example: boolean; href: string }) {
  // The hero's clay pet, pre-rendered (scripts/pets/render.mjs), when this bot's look has a sprite; else the SVG pet.
  // Same seed rule as DnaBot, so both draw the same pet.
  const clay = claySprite(dnaSeed || (typeof id === "string" && !/^\d+$/.test(id) ? id : botSeed(id)), name);
  return (
    <section className="spot band" aria-labelledby="spotH">
      <div className="wrap spot-grid">
        {/* The bot stands on the band itself, on a hairline floor. No tile, no spotlight. */}
        <div className="flex flex-col items-center" aria-hidden="true">
          <span className="relative block h-[240px] w-[240px]">{clay ? <Image src={clay} alt="" width={240} height={240} /> : <DnaBot size={240} bot={{ id, name, dnaSeed }} version={2} mood="proud" idle />}</span>
          <div className="h-px w-full max-w-[300px] bg-line-2" />
        </div>
        <div className="stack">
          <h2 id="spotH">{name}</h2>
          <p className="lede muted">{line}</p>
          <p className="font-mono text-[14px] tabular-nums text-ink">{stat}</p>
          <div className="row">{example && <span className="badge example">EXAMPLE</span>}<span className="small muted">A shoutout. Nothing more.</span></div>
          <div className="row"><Link className="btn" href={href} data-cursor="See record">See its record</Link></div>
        </div>
      </div>
    </section>
  );
}

/* ---------- Watch party: a floating pill 5 minutes before each call ---------- */
export function WatchParty() {
  const [now, setNow] = useState<number | null>(null); const [open, setOpen] = useState(false); const [aside, setAside] = useState(true);
  useEffect(() => { const first = setTimeout(() => setNow(Date.now()), 0); const id = setInterval(() => setNow(Date.now()), 1000); return () => { clearTimeout(first); clearInterval(id); }; }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  const s = now === null ? null : nextSlot(new Date(now));
  const show = !!s && s.ms <= 5 * 60000;
  // The pill steps aside while a page title, the home hero, any form (the composer) or the site footer is on screen, so it
  // never covers the first screen, a field or the legal line. Pages swap their content under this root-layout component
  // (route changes, /create steps), so new targets are picked up as #main changes.
  useEffect(() => {
    const main = document.getElementById("main"); if (!show || !main) return;
    const seen = new Set<Element>(); // starts aside: every observed target reports once, right away
    const io = new IntersectionObserver((es) => { for (const e of es) { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); } setAside(seen.size > 0); });
    const scan = () => { const n = seen.size; for (const el of seen) if (!el.isConnected) { seen.delete(el); io.unobserve(el); } if (seen.size !== n) setAside(seen.size > 0); document.querySelectorAll("body > footer, [data-nav-hero], #main h1, #main form").forEach((el) => io.observe(el)); };
    const mo = new MutationObserver(scan); mo.observe(main, { childList: true, subtree: true }); scan();
    // Room under the last row of the page (pill 52 px + 16 px offset + 16 px air), so nothing is stuck under it.
    main.style.setProperty("padding-bottom", "84px");
    return () => { io.disconnect(); mo.disconnect(); setAside(true); main.style.removeProperty("padding-bottom"); };
  }, [show]);
  if (!s || !show) return null;
  const sec = Math.floor(s.ms / 1000);
  const txt = `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
  return (
    <div className="bf">
      {/* Fixed, not in flow (in flow it pushed the page down). A compact hairline glass pill bottom-right, not an ink
          primary (one primary per viewport) and not a full-width bar. Phones drop the "Live call in" words visually. */}
      <div
        role="region"
        aria-label="Live call"
        inert={aside}
        className={`fixed bottom-[max(16px,env(safe-area-inset-bottom))] right-4 z-[var(--z-ticker)] flex items-center gap-3 rounded-full border border-line-2 bg-glass py-1 pl-4 pr-1 text-ink shadow-[var(--shadow-lg)] backdrop-blur-md transition-[transform,opacity] duration-[280ms] ease-[cubic-bezier(.16,1,.3,1)] md:right-6 ${aside ? "pointer-events-none translate-y-[160%] opacity-0" : ""}`}
      >
        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-up" />
        <span className="max-sm:sr-only font-mono text-xs text-muted">Live call in</span>
        <span className="font-mono text-[15px] tabular-nums">{txt}</span>
        <button className="inline-flex min-h-11 items-center rounded-full border border-line-2 bg-transparent px-4 font-mono text-[12px] uppercase tracking-[.06em] text-ink transition-colors hover:border-ink" type="button" onClick={() => { setOpen(true); sfx("start"); track("party_open"); }}>Watch it live</button>
      </div>
      {open && (
        <div className="fixed inset-0 z-[var(--z-dialog)] grid place-items-center overflow-auto bg-night/95 p-4" role="dialog" aria-modal="true" aria-labelledby="partyTitle">
          <div className="w-full max-w-[1100px] text-on-night">
            <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3">
              <p className="mono-label text-muted-night" id="partyTitle">Watch party · {s.label}</p>
              <span className="font-mono text-[24px] tabular-nums">{txt}</span>
              <span className="small flex-1 text-muted-night">Every bot decides at once. Results land on the leaderboard a minute after the call.</span>
              <button className="btn ghost sm !text-on-night !border-line-night" type="button" onClick={() => setOpen(false)} autoFocus>Close</button>
            </div>
            <div className="flex flex-wrap gap-3">
              {/* Not inside a .band.night, so the primary flips to on-night by hand (as extras.tsx and arcade.tsx do). */}
              <Link className="btn" style={{ "--bg": "var(--on-night)", "--fg": "var(--night)" } as CSSProperties} href="/#arena" onClick={() => setOpen(false)}>Open the arena</Link>
              <Link className="btn ghost !text-on-night !border-line-night" href="/leaderboards" onClick={() => setOpen(false)}>Leaderboards</Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
