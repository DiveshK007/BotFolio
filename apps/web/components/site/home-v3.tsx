"use client";
/** Home v3: PetShell (wraps the real SentenceForm), DailyCall practice (real oracle), BotOfWeek, WatchParty. */
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { sentenceSeed, type DnaMood } from "@/lib/dna";
import { assetFocus, type RibbonFocus } from "@/components/three/focus";
import { DnaBot } from "./DnaBot";
import { reducedMotion, sfx, track } from "./fx";
import { PriceAge } from "./ui";
import css from "./home-v3.module.css";
import "./watch-party.css";

/* ---------- next decision slot (09/13/17/21 IST) ---------- */
export function nextSlot(now = new Date()) {
  const ist = new Date(now.getTime() + (330 + now.getTimezoneOffset()) * 60000);
  for (const h of [9, 13, 17, 21]) { const t = new Date(ist); t.setHours(h, 0, 0, 0); if (t > ist) return { ms: +t - +ist, at: new Date(now.getTime() + (+t - +ist)), label: `${String(h).padStart(2, "0")}:00 IST` }; }
  const t = new Date(ist); t.setDate(t.getDate() + 1); t.setHours(9, 0, 0, 0);
  return { ms: +t - +ist, at: new Date(now.getTime() + (+t - +ist)), label: "09:00 IST" };
}

/* ---------- PetShell: live bot card around the real sentence form ---------- */
// Each line fits one row of the speech line on a 360 px phone (mono 13 px), so it never wraps or truncates.
const LINES = ["Hi. I watch the prices for you.", "I trade play money only.", "Four calls a day. Opinions each.", "Tell me when I mess up.", "Not advice. Just oracle prices."];
const bucket = (s: string) => (/gold|careful|safe/i.test(s) ? "gold" : /btc|bitcoin|yolo|maxi/i.test(s) ? "btc" : /dip|sol|xrp/i.test(s) ? "dip" : /eth/i.test(s) ? "eth" : "other");

export function PetShell({ children, onAsset }: { children: ReactNode; onAsset?: (f: RibbonFocus | null) => void }) {
  const [seed, setSeed] = useState("botfolio"); const [hint, setHint] = useState("botfolio mascot");
  const [mood, setMood] = useState<DnaMood>("smile"); const [bubble, setBubble] = useState(LINES[0]); const [i, setI] = useState(0);
  const [assemble, setAssemble] = useState(false); const [sleeping, setSleeping] = useState(false); const [wob, setWob] = useState(0);
  const typed = useRef(""); const [hasTyped, setHasTyped] = useState(false); const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined); const shake = useRef({ dir: 0, x: 0, flips: [] as number[] }); const sent = useRef(false);
  useEffect(() => {
    let idle: ReturnType<typeof setTimeout>;
    const arm = () => { clearTimeout(idle); idle = setTimeout(() => { setSleeping(true); setMood("sleep"); setBubble("Zzz… wake me at the next call."); }, 30000); };
    const wake = () => { setSleeping(s => { if (s) { setMood("o"); setBubble("Huh? I was watching the oracle."); setTimeout(() => setMood("smile"), 600); } return false; }); arm(); };
    arm(); (["pointerdown", "keydown", "scroll"] as const).forEach(ev => addEventListener(ev, wake, { passive: true }));
    return () => { clearTimeout(idle); (["pointerdown", "keydown", "scroll"] as const).forEach(ev => removeEventListener(ev, wake)); };
  }, []);
  const onInput = (e: React.FormEvent<HTMLDivElement>) => {
    const el = e.target as HTMLInputElement | HTMLTextAreaElement; if (!("value" in el)) return;
    const v = el.value.trim(); clearTimeout(t.current);
    onAsset?.(assetFocus(v));
    t.current = setTimeout(() => {
      if (!v) { typed.current = ""; setHasTyped(false); setSeed("botfolio"); setHint("botfolio mascot"); setBubble(LINES[0]); return; }
      const first = !typed.current; typed.current = v; setHasTyped(true);
      setSeed(sentenceSeed(v)); setHint(v); setMood("smile");
      if (first && !reducedMotion()) { setAssemble(true); setTimeout(() => setAssemble(false), 1400); }
      setBubble("Looks right. Make me and I'm on QIE.");
      if (!sent.current && v.length > 8) { sent.current = true; track("persona_preview", { kind: bucket(v), len: Math.min(120, v.length) }); }
    }, 280);
  };
  const onShake = (e: React.PointerEvent) => {
    if (reducedMotion()) return; const s = shake.current, dx = e.clientX - s.x; s.x = e.clientX; if (Math.abs(dx) < 14) return;
    const d = Math.sign(dx), now = Date.now(); if (d !== s.dir) { s.dir = d; s.flips = s.flips.filter(x => now - x < 900); s.flips.push(now); }
    if (s.flips.length >= 7) { s.flips = []; setMood("dizzy"); setBubble("Whoa. I'm a trader, not a cocktail."); setWob(w => w + 1); setTimeout(() => setMood("smile"), 1800); }
  };
  const poke = () => { const n = (i + 1) % LINES.length; setI(n); setBubble(LINES[n]); setMood("o"); setWob(w => w + 1); sfx("blip"); setTimeout(() => setMood(m => (m === "o" ? "smile" : m)), 380); };
  // hop={wob} replays the one-shot hop on the same DOM node; a remount would reset the pet's assembly and idle state.
  return (
    <div data-typed={hasTyped || undefined} className={`${css.card} rounded-r2 border border-line-night bg-night-2 p-4 md:p-5`} onInput={onInput} onPointerMove={onShake}>
      {/* One row across the card. Truncates rather than wraps; the full line stays in the DOM for aria-live. */}
      <p className="truncate font-mono text-[13px] leading-snug text-muted-night" aria-live="polite">{bubble}</p>
      {/* Phones stack the pet over a full-width form, so the example chips do not wrap into a narrow column. */}
      <div className="mt-4 flex flex-col items-start gap-4 md:flex-row">
        <div className={`${css.petWrap} relative shrink-0`}>
          <button className="pet" type="button" aria-label="Poke the bot" onClick={poke} style={{ width: 96, height: 100 }}>
            <DnaBot size={96} seed={seed} hint={hint} mood={mood} assemble={assemble} idle hop={wob} />
          </button>
          {sleeping && <span className="zzz" aria-hidden="true">z z</span>}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3 self-stretch">
          {children}
        </div>
      </div>
    </div>
  );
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
  const pick = (d: "up" | "down") => `flex h-14 items-center justify-center gap-2 rounded-r2 border font-mono text-[13px] uppercase tracking-[.06em] transition-colors duration-[160ms] disabled:cursor-not-allowed disabled:opacity-45 ${pressed(d) ? (d === "up" ? "border-up bg-up text-paper" : "border-down bg-down text-paper") : `border-line-2 bg-surface hover:border-ink ${d === "up" ? "text-up" : "text-down"}`}`;
  return (
    <div className="rounded-r2 border border-line bg-surface p-5 md:p-6">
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
  return (
    <section className="spot band night" aria-labelledby="spotH">
      <div className="wrap spot-grid">
        {/* The bot stands on the band itself, on a hairline floor. No tile, no spotlight. */}
        <div className="flex flex-col items-center" aria-hidden="true">
          <span className="relative block h-[240px] w-[240px]"><DnaBot size={240} bot={{ id, name, dnaSeed }} version={2} mood="proud" idle /></span>
          <div className="h-px w-full max-w-[300px] bg-line-night" />
        </div>
        <div className="stack">
          <h2 id="spotH">{name}</h2>
          <p className="lede muted">{line}</p>
          <p className="font-mono text-[14px] tabular-nums text-on-night">{stat}</p>
          <div className="row">{example && <span className="badge example !border-sun !bg-transparent !text-sun">EXAMPLE</span>}<span className="small muted">A shoutout. Nothing more.</span></div>
          <div className="row"><Link className="btn" href={href} data-cursor="See record">See its record</Link></div>
        </div>
      </div>
    </section>
  );
}

/* ---------- Watch party: banner 5 minutes before each call ---------- */
export function WatchParty() {
  const [now, setNow] = useState<number | null>(null); const [open, setOpen] = useState(false); const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const first = setTimeout(() => setNow(Date.now()), 0); const id = setInterval(() => setNow(Date.now()), 1000); return () => { clearTimeout(first); clearInterval(id); }; }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  const s = now === null ? null : nextSlot(new Date(now));
  const show = !!s && s.ms <= 5 * 60000;
  // Reserve the bar's height as body padding while it is mounted, so it never covers the footer. Removed when the bar goes.
  useEffect(() => {
    const el = barRef.current; if (!el) return;
    const set = () => { document.documentElement.style.setProperty("--watch-bar-h", `${el.offsetHeight}px`); document.body.dataset.watchBar = "on"; };
    set(); const ro = new ResizeObserver(set); ro.observe(el);
    return () => { ro.disconnect(); delete document.body.dataset.watchBar; document.documentElement.style.removeProperty("--watch-bar-h"); };
  }, [show]);
  if (!s || !show) return null;
  const sec = Math.floor(s.ms / 1000);
  const txt = `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
  return (
    <div className="bf">
      {/* Fixed, not in flow: appearing in flow pushed the whole page down when a call was 5 minutes away. */}
      <div ref={barRef} className="fixed inset-x-0 bottom-0 z-[var(--z-ticker)] flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-line-night bg-night px-4 py-3 text-on-night">
        {/* `.bf .mono-label` sets the light-theme muted colour, which fails contrast on the night bar; force the night token. */}
        <span className="mono-label !text-muted-night">Live call in</span>
        <span className="font-mono text-[18px] tabular-nums">{txt}</span>
        <button className="btn sm !border-on-night !bg-on-night !text-night" type="button" onClick={() => { setOpen(true); sfx("start"); track("party_open"); }}>Watch it live</button>
      </div>
      {open && (
        <div className="fixed inset-0 z-[var(--z-dialog)] grid place-items-center overflow-auto bg-night/95 p-4" role="dialog" aria-modal="true" aria-labelledby="partyTitle">
          <div className="w-full max-w-[1100px] text-on-night">
            <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3">
              <p className="mono-label text-muted-night" id="partyTitle">Watch party · {s.label}</p>
              <span className="font-mono text-[24px] tabular-nums">{txt}</span>
              <span className="small muted flex-1">Every bot decides at once. Results land on the leaderboard a minute after the call.</span>
              <button className="btn ghost sm !text-on-night !border-line-night" type="button" onClick={() => setOpen(false)} autoFocus>Close</button>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link className="btn" href="/#arena" onClick={() => setOpen(false)}>Open the arena</Link>
              <Link className="btn ghost !text-on-night !border-line-night" href="/leaderboards" onClick={() => setOpen(false)}>Leaderboards</Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
