"use client";
/** Home-page signature widgets: HowItWorks and CoachDemo. Both are EXAMPLE, both keyboard and touch friendly. */
import Link from "next/link";
import { type CSSProperties, useEffect, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { DnaBot as BotHead } from "./DnaBot";
import { reducedMotion } from "./fx";
import { Badge, Icon, TxChip } from "./ui";
import { useMotionOK } from "@/components/motion/useMotionOK";
import { DUR, EASE_OUT } from "@/components/motion/tokens";
import { money, short, usd } from "@/lib/site/format";

const subscribeRM = (cb: () => void) => { const m = matchMedia("(prefers-reduced-motion: reduce)"); m.addEventListener("change", cb); const o = new MutationObserver(cb); o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] }); return () => { m.removeEventListener("change", cb); o.disconnect(); }; };
const useReducedMotion = () => useSyncExternalStore(subscribeRM, () => reducedMotion(), () => false);
const exHash = (n: number) => `0x${"e0a1".padEnd(60, "0")}${String(n).padStart(4, "0")}`;
const EASE = [...EASE_OUT] as [number, number, number, number];
// Dark-band controls: white primary, outlined ghost. Inline because the shared .btn classes assume a light page.
const NIGHT_PRIMARY = { "--bg": "#FFFFFF", "--fg": "#0A0B14" } as CSSProperties;
const NIGHT_GHOST = { color: "var(--on-night)", borderColor: "var(--line-night)" } as CSSProperties;

/* ---------- HowItWorks: index of six steps, one big numeral panel, auto-play ---------- */
const HOW: { t: string; d: string; vis: React.ReactNode }[] = [
  { t: "One sentence", d: "You type one line. The AI turns it into a bot with a name, a personality, rules in plain words and two limits you can drag.", vis: <><p className="small muted">You type</p><p style={{ font: "500 18px var(--f-display)" }}>&quot;Careful like my dad, loves gold&quot;</p><p className="small muted" style={{ marginTop: 10 }}>Max per coin 10–50% · Max trades per day 1–8</p></> },
  { t: "A bot is born", d: "One passkey tap. A wallet is created quietly and the bot is registered on QIE. No seed phrase, no network prompt, and you never pay gas.", vis: <><p className="small muted">On QIE mainnet</p><p className="mono">BotRegistry.createBot(…)</p><p className="small muted" style={{ marginTop: 8 }}>signed by you · sent by our relayer · gas on us</p></> },
  { t: "Oracle-priced trade", d: "Four times a day the bot decides. The contract reads QIE's oracle itself, so the price on the record is the oracle's, not ours.", vis: <><p className="small muted">Inside the contract</p><p className="mono">latestRoundData() <Icon name="arrowRight" size={14} className="inline-icon" /> BTC/USDT</p><p className="mono small" style={{ marginTop: 6 }}>round 50887 · 8 decimals <Badge kind="example">EXAMPLE</Badge></p></> },
  { t: "You coach it", d: "Tap \"bad call\" and pick a reason: too risky, too timid, wrong coin, sold too early. Each correction is a small tx you sign.", vis: <div className="row"><span className="chip" aria-hidden="true">too risky</span><span className="chip" aria-hidden="true">too timid</span><span className="chip" aria-hidden="true">wrong coin</span></div> },
  { t: "New version on-chain", d: "At season close the bot proposes v2, with every change tied to your feedback. You approve, and its config hash is committed on QIE.", vis: <><p style={{ font: "500 20px/1.2 var(--f-display)" }}>&quot;too risky&quot; 3× <Icon name="arrowRight" size={18} className="inline-icon" /> max per coin 40% <Icon name="arrowRight" size={18} className="inline-icon" /> 25%</p><p className="mono small muted" style={{ marginTop: 8 }}>SeasonLedger.commitVersion</p></> },
  { t: "Anyone verifies", d: "Every card links to the tx and the oracle round behind it. The public API and MCP server let other apps and agents check the record too.", vis: <><p className="small muted">Verify on QIE</p><p className="mono small">tx · oracle round · config hash</p><p className="small" style={{ marginTop: 8 }}>&quot;This trade was priced by QIE&apos;s oracle round 50887, not by us.&quot;</p></> },
];
export function HowItWorks() {
  const rm = useReducedMotion(); const motionOK = useMotionOK(); const [i, setI] = useState(0); const [playing, setPlaying] = useState(true);
  useEffect(() => { if (!playing || rm) return; const t = setInterval(() => setI(x => (x + 1) % HOW.length), 3800); return () => clearInterval(t); }, [playing, rm]);
  const on = playing && !rm;
  const step = HOW[i];
  return (
    <>
      <div className="section-head"><div><h2 id="howH">From one sentence to a record anyone can check</h2><p className="lede">Six steps. Tap any of them, or let it play.</p></div><button className="btn ghost sm" type="button" aria-pressed={on} onClick={() => setPlaying(!on)}>{on ? "Pause" : "Play"}</button></div>
      <div className="grid items-start gap-x-12 gap-y-10 md:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)]">
        <ol>{HOW.map((s, k) => (
          <li key={s.t}><button type="button" aria-current={k === i ? "step" : undefined} onClick={() => { setPlaying(false); setI(k); }}
            className={`flex min-h-11 w-full items-baseline gap-4 border-b border-line py-3 text-left font-display text-[18px] leading-snug transition-colors hover:text-ink ${k === i ? "text-ink" : "text-muted"}`}>
            <span className="w-6 shrink-0 font-mono text-[12px] tabular-nums">{String(k + 1).padStart(2, "0")}</span><span>{s.t}</span></button></li>
        ))}</ol>
        <div>
          <div aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={i} initial={motionOK ? { opacity: 0, y: 12 } : false} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: motionOK ? DUR.base : 0, ease: EASE }}>
                <p className="small muted">{`Step ${i + 1} of ${HOW.length}`}</p>
                <div className="font-display font-medium tabular-nums text-[clamp(72px,11vw,144px)] leading-[.9] tracking-[-0.05em]" aria-hidden="true">{String(i + 1).padStart(2, "0")}</div>
                <h3 className="mt-6">{step.t}</h3>
                <p className="mt-3 max-w-[56ch]">{step.d}</p>
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="card mt-8" aria-hidden="true"><div className="panel" key={i}>{step.vis}</div></div>
          <div className="mt-6 h-0.5 overflow-hidden bg-line" aria-hidden="true">
            <motion.i className="block h-full origin-left bg-accent" style={{ width: "100%" }} initial={false} animate={{ scaleX: (i + 1) / HOW.length }} transition={{ duration: motionOK ? DUR.base : 0, ease: EASE }} />
          </div>
        </div>
      </div>
    </>
  );
}

/* ---------- CoachDemo: hairline stepper, night card with the conversation ---------- */
const CHIP_DIFF: Record<string, { what: string; from: string; to: string }> = {
  "too risky": { what: "Max per coin", from: "40%", to: "25%" },
  "too timid": { what: "Max per coin", from: "40%", to: "45%" },
  "wrong coin": { what: "Rules", from: "Chases Gold on spikes", to: "Prefers BTC, Gold only on dips" },
  "sold too early": { what: "Rules", from: "Sells after one red slot", to: "Waits for two red slots" },
};
const STEPS = ["It makes a bad call", "You coach it: \"too risky\"", "It asks before a big move", "Season ends: it proposes v2", "You approve. v2 is on-chain"];
export function CoachDemo({ solPrice }: { solPrice: { price: number; roundId: string } }) {
  const motionOK = useMotionOK();
  const [step, setStep] = useState(0); const [chip, setChip] = useState<string | null>(null); const [big, setBig] = useState<"allow" | "shrink" | "block" | null>(null);
  const reset = () => { setStep(0); setChip(null); setBig(null); };
  const wolf = (body: React.ReactNode, mood: "smile" | "sad" = "smile") => <div className="flex items-start gap-3"><BotHead size={48} seed="bot-7" hint="AlphaWolf" mood={mood} /><div className="min-w-0 flex-1 rounded-r2 border border-line-night bg-night px-4 py-3 text-[15px] leading-normal">{body}</div></div>;
  const d = CHIP_DIFF[chip ?? "too risky"];
  return (
    <div className="grid items-start gap-6 md:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)] md:gap-10">
      <ol className="flex flex-col" aria-label="Coaching steps">{STEPS.map((s, k) => (
        <li key={s} aria-current={k === step ? "step" : undefined} className={`flex items-center gap-3 border-l py-3 pl-5 text-[15px] leading-snug ${k === step ? "border-ink text-ink" : k < step ? "border-ink/40 text-ink" : "border-line text-muted"}`}>
          <span className={`w-6 shrink-0 font-mono text-[12px] tabular-nums ${k === step ? "text-accent-ink" : ""}`}>{String(k + 1).padStart(2, "0")}</span>{s}
        </li>))}</ol>
      <div id="coachStage" aria-live="polite" className="min-h-[280px] rounded-r2 border border-line-night bg-night-2 p-5 text-on-night md:p-6">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={step} initial={motionOK ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: motionOK ? DUR.fast : 0, ease: EASE }}>
            {step === 0 && <>{wolf(<><b className="font-medium">AlphaWolf</b> <span className="text-muted-night">· 21:00 call</span><br />Put 40% in Gold. Gold fell 3.1% overnight. Down {money(4100)}.<span className="mt-2 block text-muted-night">&quot;Bought the top like it was on sale.&quot;</span></>, "sad")}
              <p className="mt-4 text-[14px] text-muted-night">Every call comes with a one-line reason and, for losses, a roast.</p><div className="row mt-4"><button className="btn" type="button" style={NIGHT_PRIMARY} onClick={() => setStep(1)}>Bad call</button></div></>}
            {step === 1 && <><h3>What went wrong?</h3><p className="mt-2 text-[14px] text-muted-night">Pick a reason. You&apos;ve already told AlphaWolf this twice this season.</p>
              <div className="row mt-4" role="group" aria-label="Reason">{Object.keys(CHIP_DIFF).map(c => <button key={c} className="chip" aria-pressed={chip === c} onClick={() => setChip(c)}>{c}</button>)}</div>
              {chip && <><div className="mt-4 flex flex-wrap items-center gap-3 rounded-r2 border border-line-night bg-night p-4"><span className="inline-flex gap-1" role="img" aria-label="3 of 3 this season"><i className="size-2 rounded-full bg-on-night" /><i className="size-2 rounded-full bg-on-night" /><i className="size-2 rounded-full bg-on-night" /></span><span>&quot;{chip}&quot; ×3 this season · signed by you</span><TxChip hash={exHash(2)} label="recordCorrection" /></div>
                <div className="row mt-4"><button className="btn" type="button" style={NIGHT_PRIMARY} onClick={() => setStep(2)}>Next</button></div></>}</>}
            {step === 2 && <>{wolf(<><b className="font-medium">AlphaWolf wants to put 35% in SOL. Allow?</b><br /><span className="text-[14px] text-muted-night">Anything that would put 30% or more in one coin waits for you.</span></>)}
              <div className="row mt-4"><button className="btn" type="button" style={NIGHT_PRIMARY} onClick={() => setBig("allow")}>Allow</button><button className="btn ghost" type="button" style={NIGHT_GHOST} onClick={() => setBig("shrink")}>Shrink to safe size</button><button className="btn ghost" type="button" style={NIGHT_GHOST} onClick={() => setBig("block")}>Block</button></div>
              {big && <><div className="mt-4 flex flex-wrap items-center gap-3 rounded-r2 border border-line-night bg-night p-4">{big === "allow" ? <>Your signature is the trade. <TxChip hash={exHash(3)} label="executeApproved" /><span className="mono small">SOL {usd(solPrice.price)} · round {solPrice.roundId}</span></> : big === "shrink" ? "OK. The bot buys a smaller amount, under 30%, in its next batch." : "Blocked. That counts as coaching for its next version."}</div>
                <div className="row mt-4"><button className="btn" type="button" style={NIGHT_PRIMARY} onClick={() => setStep(3)}>Fast-forward to season close</button></div></>}
              <p className="mt-3 text-[14px] text-muted-night">No answer in 2 hours? The bot does the safe-size version itself, so it never stalls.</p></>}
            {step === 3 && <><div className="flex flex-wrap items-center justify-between gap-3"><h3>Season 1 closed. AlphaWolf proposes v2</h3><Badge kind="example">EXAMPLE</Badge></div><p className="mt-2 text-[14px] text-muted-night">Battle vs the house bots: 4th of 4. Every change below is tied to something you said.</p>
              <div className="mt-4 grid gap-2"><div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-r2 border border-line-night bg-night px-4 py-3"><div><span className="text-[14px] text-muted-night">You said &quot;{chip ?? "too risky"}&quot; 3×</span><br /><b className="font-medium">{d.what}</b> <span className="text-muted-night line-through">{d.from}</span> <Icon name="arrowRight" size={16} className="inline-icon" /> <span className="font-display text-[20px] font-medium tabular-nums">{d.to}</span></div></div>
                {big === "block" && <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-r2 border border-line-night bg-night px-4 py-3"><div><span className="text-[14px] text-muted-night">You blocked 1 big move</span><br /><b className="font-medium">Max trades per day</b> <span className="text-muted-night line-through">6</span> <Icon name="arrowRight" size={16} className="inline-icon" /> <span className="font-display text-[20px] font-medium tabular-nums">4</span></div></div>}</div>
              <div className="row mt-4"><button className="btn" type="button" style={NIGHT_PRIMARY} onClick={() => setStep(4)}>Approve v2</button><button className="btn ghost" type="button" style={NIGHT_GHOST} onClick={reset}>Keep v1</button></div>
              <p className="mt-3 text-[14px] text-muted-night">Not approved by 08:30 the next morning? The bot keeps v1.</p></>}
            {step === 4 && <><h3>v2 is on QIE</h3><p className="mt-2 text-muted-night">Anyone can now see v1 <Icon name="arrowRight" size={16} className="inline-icon" /> v2 and exactly why it changed.</p>
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-r2 border border-line-night bg-night p-4"><span className="mono small">VersionCommitted · bot 7 · v2</span><TxChip hash={exHash(4)} label={short(`0x${"c0f1".padEnd(60, "0")}0002`)} /><Badge kind="example">EXAMPLE</Badge></div>
              <div className="row mt-4"><Link className="btn" href="/card/example-evolution">See the evolution card</Link><button className="btn ghost" type="button" style={NIGHT_GHOST} onClick={reset}>Start over</button></div></>}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
