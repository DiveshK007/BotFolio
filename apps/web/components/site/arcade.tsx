"use client";
/** Site widgets: Ticker (oracle strip), Arena (season race), Flap (countdown digits), HoloEffects (no-op), CustodyTrace. */
import { reducedMotion } from "./fx";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { AssetId } from "@botfolio/shared";
import { Badge } from "./ui";
import { useMotionOK } from "@/components/motion/useMotionOK";
import { cryptoDelayed, tickerAge } from "@/lib/site/format";
import type { DnaMood } from "@/lib/dna";
import { Playground, type PlaygroundRow } from "./Playground";
import { moodForMove, nextRet, rankRows } from "./runner-chart-logic";
import { callSummary, ptsText, restMood } from "./playground-logic";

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
const onNightPrimary = { "--bg": "var(--on-night)", "--fg": "var(--night)" } as CSSProperties;
const signed = (ret: number) => `${ret >= 0 ? "+" : "-"}${Math.abs(ret).toFixed(2)} percent`;

/**
 * The season race as a pet playground (Playground.tsx): each bot's ledge sits at its season return on one shared scale.
 * status "example": moves are simulated (seeded, one move per call) and labelled EXAMPLE SIMULATION. status "live":
 * real current returns only, no history and no calls (the server has no call log yet). No history is drawn in either
 * mode. btcSeries and btcRound are unused: BTC is not drawn on the season race (SPEC section 1). page.tsx still passes them.
 */
export function Arena({ initial, status, note }: { initial: Racer[]; btcSeries: number[]; btcRound: string; status: "live" | "example"; note?: string }) {
  const example = status === "example";
  const [racers, setRacers] = useState<Racer[]>(initial);
  const [moods, setMoods] = useState<Record<string, DnaMood>>({});
  const [bubbles, setBubbles] = useState<Record<string, { text: string; mood: DnaMood; move: number } | "dots">>({});
  const [summary, setSummary] = useState("");
  const [slot, setSlot] = useState<{ ms: number; label: string } | null>(null); // set on mount: avoids server/client clock mismatch
  const [calling, setCalling] = useState(false);
  const [announce, setAnnounce] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const calls = useRef(0), timers = useRef<ReturnType<typeof setTimeout>[]>([]), runRef = useRef<() => void>(() => {});
  const latest = useRef({ racers });
  useEffect(() => { latest.current = { racers }; }, [racers]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    let visible = false;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.15 });
    if (box.current) io.observe(box.current);
    const first = setTimeout(() => setSlot(nextSlot()), 0);
    const clock = setInterval(() => {
      if (!visible || document.hidden) return;
      const s = nextSlot(); setSlot(s);
      if (example && Math.floor(s.ms / 1000) === 0) runRef.current(); /* auto-run at the real slot time */
    }, 1000);
    return () => { io.disconnect(); clearTimeout(first); clearInterval(clock); };
  }, [example]);
  const runCall = () => {
    if (calling || !example) return;
    setCalling(true);
    setAnnounce("Bots are thinking.");
    setBubbles(Object.fromEntries(racers.map(r => [String(r.id), "dots" as const])));
    setMoods(Object.fromEntries(racers.map(r => [String(r.id), "think" as DnaMood])));
    const fast = rm(), n = ++calls.current;
    timers.current.push(setTimeout(() => {
      const { racers: cur } = latest.current;
      // Rounded to cents of a point so the bubble, the summary and the list agree with the two-decimal returns.
      const moves = cur.map(r => { const next = nextRet(r.ret, r.vol, r.id, n); return { r, next, move: Math.round((next - r.ret) * 100) / 100 }; });
      setRacers(cur.map((r, i) => ({ ...r, ret: moves[i].next })));
      setMoods(Object.fromEntries(moves.map(({ r, move }) => [String(r.id), moodForMove(move)])));
      setBubbles(Object.fromEntries(moves.map(({ r, move }) => [String(r.id), { text: move >= 0 ? r.lines[0] : r.lines[1], mood: moodForMove(move), move }])));
      const sum = callSummary(n, moves.map(({ r, move }) => ({ name: r.name, move })));
      setSummary(sum);
      const ranked = rankRows(moves.map(({ r, next }) => ({ ...r, ret: next })));
      // Every bot's line is read out, not only the top and the lowest (the stage bubbles are aria-hidden).
      const said = moves.map(({ r, move }) => `${r.name}, ${ptsText(move).replace("pts", "points")}: ${move >= 0 ? r.lines[0] : r.lines[1]}`).join(" ");
      if (ranked.length) setAnnounce(`Call done. Top: ${ranked[0].name} at ${signed(ranked[0].ret)}. Lowest: ${ranked[ranked.length - 1].name} at ${signed(ranked[ranked.length - 1].ret)}. ${sum} ${said}`);
    }, fast ? 300 : 1500));
    // Reasons stay up at least as long with reduced motion (on desktop the bubble is their only visible copy).
    timers.current.push(setTimeout(() => { setBubbles({}); setCalling(false); }, 4600));
  };
  useEffect(() => { runRef.current = runCall; });
  // Memoised: the countdown re-renders Arena every second, and fresh row objects would defeat memo on every pet and row.
  const rows: PlaygroundRow[] = useMemo(() => {
    const top = rankRows(racers.filter(r => !r.isHouse))[0]; // same tie order as the ranked list, so the crown sits on the first human row
    return racers.map(r => {
      const id = String(r.id), b = bubbles[id];
      return {
        id, name: r.name, personaText: r.personaText, dnaSeed: r.dnaSeed, isHouse: r.isHouse, you: r.you, owner: r.owner,
        ret: r.ret, mood: moods[id] ?? restMood(r.ret),
        thinking: b === "dots", bubble: b && b !== "dots" ? b.text : null, move: b && b !== "dots" ? b.move : null, crown: r === top,
      };
    });
  }, [racers, moods, bubbles]);
  const empty = !example && rows.length === 0; // live with nothing loaded (worker down): claim nothing, show the note
  const foot = (
    <div className="arena-foot"><span>{example
      ? `Lit rail = $100,000. Above it = up this season. Moves are simulated until the app is live.${note ? ` ${note}` : ""}`
      : empty ? note ?? ""
      : `Current season return, settled against QIE's official mainnet oracle.${note ? ` ${note}` : ""}`}</span>
      {/* aria-disabled, not disabled: a disabled button drops keyboard focus mid-call; runCall already ignores repeats. */}
      {example && <button className="btn sm" type="button" style={onNightPrimary} onClick={runCall} aria-disabled={calling}>Run a call now</button>}</div>
  );
  return (
    <div className={`arena ${calling ? "calling" : ""}`} ref={box}>
      <div className="arena-head"><h3>Season race</h3>
        <div className="slot"><span className="lbl">{`Next call at ${slot?.label ?? "--:-- IST" /* same mono width as "13:00 IST": no wrap shift when the clock mounts */}`}</span><Flap className="countdown" text={slot ? hms(slot.ms) : "--:--:--"} /></div>
        {example ? <Badge kind="example">EXAMPLE SIMULATION</Badge> : empty ? null : <Badge kind="live">LIVE · CURRENT RETURNS</Badge>}</div>
      {/* The footer (with the call button) goes inside the board so stacked layouts put it right under the stage. */}
      {empty ? foot : <Playground rows={rows} mode={example ? "example" : "live"} announce={announce} summary={summary} foot={foot} />}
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
