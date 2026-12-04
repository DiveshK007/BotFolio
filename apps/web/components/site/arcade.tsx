"use client";
/** Site widgets: Ticker (oracle strip), Arena (season race), Flap (countdown digits), HoloEffects (no-op), CustodyTrace. */
import { reducedMotion } from "./fx";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { motion } from "framer-motion";
import type { AssetId } from "@botfolio/shared";
import { DnaBot as BotHead } from "./DnaBot";
import { Badge, Icon } from "./ui";
import { DrawPath } from "@/components/motion/DrawPath";
import { useMotionOK } from "@/components/motion/useMotionOK";
import { DUR, EASE_OUT } from "@/components/motion/tokens";
import { cryptoDelayed, short, tickerAge, usd } from "@/lib/site/format";
import type { DnaMood } from "@/lib/dna";

const rm = () => reducedMotion();

/* ---------- Flap: the countdown as plain tabular mono digits (no split-flap tiles) ---------- */
export function Flap({ text, className }: { text: string; className?: string }) {
  return <span className={`font-mono tabular-nums ${className ?? ""}`} role="img" aria-label={text}>{text}</span>;
}

/* ---------- Ticker: one hairline strip of oracle prices ---------- */
/** updatedAt is the oracle's unix seconds. Ages and LIVE/DELAYED are worked out after mount, so cached HTML never carries them. */
export interface TickerItem { asset: AssetId; price: string; roundId: string; updatedAt: number }
export function Ticker({ items, status }: { items: TickerItem[] | null; status: "live" | "example" | "error" }) {
  const [now, setNow] = useState<number | null>(null);
  const motionOK = useMotionOK();
  const belt = useRef<HTMLDivElement>(null);
  const loop = useRef<Animation | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now() / 1000);
    const first = setTimeout(tick, 0), id = setInterval(tick, 30_000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, []);
  // Two identical copies, so moving by exactly one copy loops with no jump. Transform only, 40 px a second.
  useEffect(() => {
    const el = belt.current;
    if (!el || !motionOK || !items?.length) return;
    const half = el.scrollWidth / 2;
    const a = el.animate([{ transform: "translateX(0)" }, { transform: `translateX(-${half}px)` }], { duration: (half / 40) * 1000, iterations: Infinity });
    loop.current = a;
    return () => { a.cancel(); loop.current = null; };
  }, [motionOK, items]);
  const delayed = now !== null && !!items && cryptoDelayed(items, now);
  const row = (aria: boolean) => (
    <span className="row" aria-hidden={aria || undefined} style={aria && !motionOK ? { display: "none" } : undefined}>
      {(items ?? []).map(it => {
        const age = now === null ? null : tickerAge(it.asset, it.updatedAt, now);
        return <span className="ticker-item" key={it.asset}><b>{it.asset}</b><span className="tabular-nums">{it.price}</span><span className="r">{`round ${it.roundId}`}</span>{age && <><span className={`d ${age.tone}`} /><span className="r">{age.text} old</span></>}</span>;
      })}
    </span>
  );
  const badge = status === "example" ? <Badge kind="example">EXAMPLE</Badge>
    : status !== "live" || now === null ? null
    : delayed ? <Badge kind="delayed" title="Every crypto price is older than 30 min, so bots hold crypto until a fresh one.">DELAYED</Badge>
    : <Badge kind="live">LIVE</Badge>;
  const pause = () => loop.current?.pause();
  const play = () => loop.current?.play();
  return (
    <div className="ticker" role="region" aria-label="Oracle prices ticker, focus to pause" tabIndex={0} onPointerEnter={pause} onPointerLeave={play} onFocus={pause} onBlur={play}>
      <span className="ticker-label"><span>QIE ORACLE</span>{badge}</span>
      <div className="ticker-track" tabIndex={-1}>{status === "error" || !items ? <span className="ticker-item">Oracle prices unavailable right now · check mainnet.qie.digital</span> : <div ref={belt} className="flex w-max">{row(false)}{row(true)}</div>}</div>
    </div>
  );
}

/* ---------- Arena: season race + next-call countdown + "bots are thinking" ---------- */
export interface Racer { id: number | string; name: string; personaText?: string; dnaSeed?: string | null; isHouse?: boolean; owner?: string; ret: number; vol: number; you?: boolean; lines: [string, string] }
function nextSlot() {
  const now = new Date(), ist = new Date(now.getTime() + (330 + now.getTimezoneOffset()) * 60000);
  for (const h of [9, 13, 17, 21]) { const t = new Date(ist); t.setHours(h, 0, 0, 0); if (t > ist) return { ms: +t - +ist, label: `${String(h).padStart(2, "0")}:00 IST` }; }
  const t = new Date(ist); t.setDate(t.getDate() + 1); t.setHours(9, 0, 0, 0); return { ms: +t - +ist, label: "09:00 IST" };
}
const hms = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map(n => String(n).padStart(2, "0")).join(":"); };
const laneX = (r: number) => Math.max(4, Math.min(96, 50 + (r / 14) * 46));
const onNightPrimary = { "--bg": "#FFFFFF", "--fg": "#0A0B14" } as CSSProperties;
const CROWN = <svg width="14" height="11" viewBox="0 0 16 12" aria-hidden="true" focusable="false" style={{ color: "var(--sun)" }}><path d="M1 11 2.5 3.5 6 7 8 1.5 10 7l3.5-3.5L15 11z" fill="currentColor" /></svg>;
// The chart line uses the dark-band accent: 3:1 needs a lighter tint than #4C5BFF on --night-2.
const CHART_STROKE = "#8FA2FF";

/**
 * status "example": moves are simulated (seeded random walk) and labelled EXAMPLE SIMULATION.
 * status "live": pass real racers each revalidate; the client only animates between server values (no simulation).
 */
export function Arena({ initial, btcSeries, btcRound, status, note }: { initial: Racer[]; btcSeries: number[]; btcRound: string; status: "live" | "example"; note?: string }) {
  const [racers, setRacers] = useState<Racer[]>(initial);
  const [series, setSeries] = useState(btcSeries);
  const [slot, setSlot] = useState<{ ms: number; label: string } | null>(null); // set on mount: avoids server/client clock mismatch
  const [calling, setCalling] = useState(false);
  const [bubbles, setBubbles] = useState<Record<string, { text: string; mood: DnaMood } | "dots">>({});
  const box = useRef<HTMLDivElement>(null);
  const runRef = useRef<() => void>(() => {});
  const seed = useRef(1337);
  const motionOK = useMotionOK();
  const rand = () => { seed.current = (seed.current * 16807) % 2147483647; return (seed.current - 1) / 2147483646; };
  useEffect(() => {
    let visible = false;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.15 });
    if (box.current) io.observe(box.current);
    const first = setTimeout(() => setSlot(nextSlot()), 0);
    const clock = setInterval(() => { if (!visible) return; const s = nextSlot(); setSlot(s); if (Math.floor(s.ms / 1000) === 0) runRef.current(); /* auto-run at the real slot time */ }, 1000);
    const walk = setInterval(() => {
      if (!visible || calling || rm() || status !== "example") return;
      setRacers(rs => rs.map(r => ({ ...r, ret: Math.max(-14, Math.min(14, r.ret + (rand() - 0.5) * r.vol)) })));
      setSeries(s => [...s.slice(1), s[s.length - 1] * (1 + (rand() - 0.5) * 0.004)]);
    }, 2200);
    return () => { io.disconnect(); clearTimeout(first); clearInterval(clock); clearInterval(walk); };
  }, [calling, status]);
  const runCall = () => {
    if (calling) return; setCalling(true);
    setBubbles(Object.fromEntries(racers.map(r => [String(r.id), "dots" as const])));
    const fast = rm();
    setTimeout(() => {
      const next = racers.map(r => ({ ...r, d: status === "example" ? (rand() - 0.45) * r.vol * 3.2 : 0 }));
      setRacers(next.map(({ d, ...r }) => ({ ...r, ret: Math.max(-14, Math.min(14, r.ret + d)) })));
      setBubbles(Object.fromEntries(next.map(r => [String(r.id), { text: r.d >= 0 ? r.lines[0] : r.lines[1], mood: (r.d > 0.15 ? "proud" : r.d < -0.15 ? "sad" : "think") as DnaMood }])));
    }, fast ? 0 : 1500);
    setTimeout(() => { setBubbles({}); setCalling(false); }, fast ? 2500 : 5200);
  };
  useEffect(() => { runRef.current = runCall; });
  const humans = racers.filter(r => !r.isHouse); const top = humans.reduce((a, r) => (r.ret > a.ret ? r : a), humans[0]);
  const ranked = useMemo(() => [...racers].sort((a, b) => b.ret - a.ret), [racers]);
  const W = 600, H = 120, min = series.length ? Math.min(...series) : 0, max = series.length ? Math.max(...series) : 1, y = (v: number) => H - 14 - ((v - min) / (max - min || 1)) * (H - 40);
  const pts = series.map((v, i) => `${((i / (series.length - 1)) * W).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <div className={`arena ${calling ? "calling" : ""}`} ref={box}>
      <div className="arena-head"><h3>Season race</h3>
        <div className="slot"><span className="lbl">{`Next call at ${slot?.label ?? "…"}`}</span><Flap className="countdown" text={slot ? hms(slot.ms) : "--:--:--"} /></div>
        {status === "example" ? <Badge kind="example">EXAMPLE SIMULATION</Badge> : <Badge kind="live">LIVE</Badge>}</div>
      {series.length > 1 && <div className="spark" aria-hidden="true">
        <DrawPath viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none"><polyline points={pts} fill="none" stroke={CHART_STROKE} strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" /></DrawPath>
        <div className="now"><span>BTC/USDT</span><b>{usd(series[series.length - 1] ?? 0)}</b><span>{`round ${btcRound}${status === "example" ? " · example" : ""}`}</span></div></div>}
      <ol className="lanes" aria-label="Season return by bot">
        {ranked.map(r => { const b = bubbles[String(r.id)]; const x = laneX(r.ret); return (
          <motion.li layout={motionOK ? "position" : false} transition={{ duration: DUR.base, ease: [...EASE_OUT] as [number, number, number, number] }} key={r.id} className={`lane ${r.you ? "you" : ""}`}>
            <div className="who"><b>{r.name}</b>{r.isHouse ? <span className="house">HOUSE</span> : r.you ? <span className="house" style={{ color: "#8FA2FF" }}>YOURS</span> : r.owner ? <span className="mono text-[12px] text-muted-night">{short(r.owner)}</span> : null}</div>
            <div className="track"><span className={`runner ${x < 30 ? "l" : x > 70 ? "r" : ""}`} style={{ transform: `translate(calc(${x}cqw - 26px), -50%)` }}>
              <BotHead size={54} bot={{ id: r.id, name: r.name, personaText: r.personaText, dnaSeed: r.dnaSeed }} mood={b && b !== "dots" ? b.mood : "smile"} />
              {/* role="img": screen readers ignore aria-label on a plain span (axe aria-prohibited-attr, #147) */}
              {r === top && <span className="crown" role="img" aria-label="Top human-raised bot">{CROWN}</span>}
              {b && <span className={`think ${b === "dots" ? "dots" : ""}`}>{b === "dots" ? "thinking" : b.text}</span>}
            </span></div>
            <div className={`ret ${r.ret >= 0 ? "up" : "down"}`}><Icon name={r.ret >= 0 ? "arrowUp" : "arrowDown"} size={14} />{`${r.ret >= 0 ? "+" : "−"}${Math.abs(r.ret).toFixed(2)}%`}</div>
          </motion.li>); })}
      </ol>
      <div className="arena-foot"><span>Centre line = $100,000. Right of it = up this season.{status === "example" ? " Moves are simulated until the app is live." : ""}{note ? ` ${note}` : ""}</span><button className="btn sm" type="button" style={onNightPrimary} onClick={runCall} disabled={calling}>{status === "example" ? "Run a call now" : "Replay the last call"}</button></div>
    </div>
  );
}

/* ---------- CustodyTrace: card → tx → block → round → feed, lit one by one ---------- */
export interface CustodyNode { tag: string; title: string; body: React.ReactNode }
export function CustodyTrace({ nodes, run }: { nodes: CustodyNode[]; run: number }) {
  const [lit, setLit] = useState(0);
  useEffect(() => {
    if (!run) return;
    const gap = rm() ? 0 : 480; const ts = [setTimeout(() => setLit(0), 0), ...nodes.map((_, i) => setTimeout(() => setLit(i + 1), 250 + i * gap))];
    return () => ts.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);
  return (
    <div className="bf">
      <ol className="custody">
        {nodes.map((n, i) => <li key={n.tag} className={`${i < lit ? "lit" : ""} ${i < lit - 1 ? "done" : ""}`}><span className="node">{n.tag}</span><div><div className="k">{n.title}</div><div className="v">{n.body}</div></div></li>)}
      </ol>
    </div>
  );
}
