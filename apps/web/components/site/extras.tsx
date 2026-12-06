"use client";
/** v3 extras: Bot Dex grid, season race replay, talk to a bot, share-card PNG, judges attract mode, verify any tx, bot page evolution + trust gauge. */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { botSeed, dnaSvg, dnaTraits } from "@/lib/dna";
import { ClayPet } from "./ClayPet";
import { Badge, Icon, Pct, pctTxt } from "./ui";
import type { VerifiedTrade } from "@/lib/site/verify";
import { e8ToNumber, priceDecimals, usd } from "@/lib/site/format";
import { reducedMotion, sfx, track } from "./fx";

/* ================= Bot Dex ================= */
export interface DexBot { id: string; name: string; persona?: string; dnaSeed?: string | null; isHouse?: boolean; returnPct?: number | null; version?: number }
const LABEL: Record<string, string> = { square: "Boxy", round: "Round", capsule: "Capsule", tv: "TV", egg: "Egg", visor: "Visor", cyclops: "Cyclops", sleepy: "Sleepy", ball: "Ball antenna", bolt: "Lightning", sprout: "Sprout", coil: "Coil", twin: "Twin antennas", none: "None", chain: "Gold chain", ears: "Side sensors", headphones: "Headphones", glasses: "Glasses", bow: "Bow", cap: "Cap", scarf: "Scarf", band: "Doctor band", blush: "Blush", stripes: "Stripes", spots: "Spots" };
const GROUPS: [keyof Omit<ReturnType<typeof dnaTraits>, "pal" | "version" | "pat">, string, string[]][] = [
  ["body", "Body", ["square", "round", "capsule", "tv", "egg"]], ["eyes", "Eyes", ["round", "visor", "cyclops", "sleepy"]],
  ["ant", "Antenna", ["ball", "bolt", "sprout", "coil", "twin", "none"]], ["acc", "Extra", ["chain", "ears", "headphones", "glasses", "bow", "cap", "scarf", "band", "none"]],
];
export function DexGrid({ bots, example }: { bots: DexBot[]; example: boolean }) {
  const [f, setF] = useState<Record<string, string | null>>({ body: null, eyes: null, ant: null, acc: null });
  const [q, setQ] = useState(""); const [open, setOpen] = useState<DexBot | null>(null);
  const withTraits = useMemo(() => bots.map(b => ({ b, t: dnaTraits(b.dnaSeed || botSeed(b.id), `${b.name} ${b.persona ?? ""}`, b.version ?? 1) })), [bots]);
  const list = withTraits.filter(({ b, t }) => GROUPS.every(([k]) => !f[k] || t[k] === f[k]) && (!q || b.name.toLowerCase().includes(q.toLowerCase())));
  const ot = open ? dnaTraits(open.dnaSeed || botSeed(open.id), `${open.name} ${open.persona ?? ""}`, open.version ?? 1) : null;
  return (
    <div className="bf">
      <div className="dex-filters">
        <label className="sr-only" htmlFor="dexQ">Search bots</label><input className="inp" id="dexQ" placeholder="Search by name" value={q} onChange={e => setQ(e.target.value)} />
        {GROUPS.map(([k, label, opts]) => <div className="dex-group" role="group" aria-label={label} key={k}><span className="mono-label">{label}</span>
          {opts.map(o => <button key={o} type="button" className="chip" aria-pressed={f[k] === o} onClick={() => { setF(x => ({ ...x, [k]: x[k] === o ? null : o })); sfx("tick"); track("dex_filter", { group: k, value: o }); }}>{LABEL[o]}</button>)}</div>)}
        <button type="button" className="btn ghost sm" onClick={() => { setF({ body: null, eyes: null, ant: null, acc: null }); setQ(""); }}>Clear filters</button>
      </div>
      <p className="small muted" aria-live="polite" style={{ margin: "10px 0 16px" }}>{list.length} of {bots.length} bots {example && <Badge kind="example">EXAMPLE BOTS</Badge>}</p>
      <ul className="dex">
        {list.length ? list.map(({ b }) => (
          <li key={b.id}><button type="button" className="dex-card" onClick={() => { setOpen(b); sfx("blip"); }}>
            <ClayPet size={86} bot={{ id: b.id, name: b.name, personaText: b.persona, dnaSeed: b.dnaSeed }} version={b.version ?? 1} /><b>{b.name}</b>
            {typeof b.returnPct === "number" && <span className="small"><Pct n={b.returnPct} /></span>}
            {b.isHouse && <Badge kind="house">HOUSE</Badge>}{(b.version ?? 1) >= 2 && <Badge kind="new">{`v${b.version}`}</Badge>}</button></li>
        )) : <li className="dex-empty"><p><b>No bot has that combo yet.</b> Yours could be the first.</p><Link className="btn sm" href="/">Make one</Link></li>}
      </ul>
      {open && ot && (
        <div className="party" role="dialog" aria-modal="true" aria-labelledby="dexName" onClick={e => e.target === e.currentTarget && setOpen(null)}>
          <div className="dex-modal" style={{ display: "block", position: "relative" }}>
            <div className="dex-big"><ClayPet size={160} bot={{ id: open.id, name: open.name, personaText: open.persona, dnaSeed: open.dnaSeed }} version={open.version ?? 1} mood="proud" /></div>
            <h2 id="dexName" style={{ marginTop: 14 }}>{open.name}</h2>
            <ul className="traits">{([["Body", ot.body], ["Eyes", ot.eyes], ["Antenna", ot.ant], ["Extra", ot.acc], ["Pattern", ot.pat]] as const).map(([k, v]) => <li key={k}><span>{k}</span><b>{LABEL[v] ?? v}</b></li>)}</ul>
            <div className="row" style={{ marginTop: 14 }}><Link className="btn sm" href={`/bot/${open.id}`}>Open its page</Link><ShareCardButton title={open.name} line="One of a kind, drawn from its own DNA." stat={typeof open.returnPct === "number" ? `${pctTxt(open.returnPct)} this season` : ""} seed={open.dnaSeed || botSeed(open.id)} hint={`${open.name} ${open.persona ?? ""}`} example={example} /><button className="btn ghost sm" type="button" onClick={() => setOpen(null)} autoFocus>Close</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ================= Season race replay ================= */
export interface RaceSeries { id: string; name: string; isHouse?: boolean; points: number[] /* return % at each mark */ }
export function RaceReplay({ series, labels, example }: { series: RaceSeries[]; labels: string[]; example: boolean }) {
  const last = labels.length - 1; const [i, setI] = useState(last); const [play, setPlay] = useState(false); const ROW = 54;
  useEffect(() => { if (!play) return; const id = setInterval(() => setI(x => { if (x >= last) { setPlay(false); return x; } sfx("tick"); return x + 1; }), reducedMotion() ? 400 : 1000); return () => clearInterval(id); }, [play, last]);
  const ranked = series.map((s, k) => ({ k, v: s.points[i] ?? 0 })).sort((a, b) => b.v - a.v); const rank = new Map(ranked.map((r, n) => [r.k, n]));
  return (
    <div className="bf"><div className="race card">
      <div className="block-head"><div className="row"><h2 className="text-[18px] font-medium">Season, call by call</h2>{example && <Badge kind="example">EXAMPLE DATA</Badge>}</div><span className="mono-label" aria-live="polite">{labels[i]}</span></div>
      <div className="relative" style={{ height: series.length * ROW }}>
        {series.map((s, k) => { const v = s.points[i] ?? 0; return (
          <div key={s.id} className="absolute inset-x-0 top-0 flex flex-wrap items-center gap-x-3 transition-transform duration-[280ms] ease-out motion-reduce:transition-none" style={{ height: ROW - 8, transform: `translateY(${(rank.get(k) ?? 0) * ROW}px)` }}>
            <ClayPet size={40} bot={{ id: s.id, name: s.name }} /><span className="w-24 shrink-0 truncate text-[15px] sm:w-44">{s.name}{s.isHouse && <> <Badge kind="house">HOUSE</Badge></>}</span>
            <span className="mono order-2 ml-auto shrink-0 whitespace-nowrap text-right text-[13px] tabular-nums sm:order-none sm:ml-0">${Math.round(100000 * (1 + v / 100)).toLocaleString("en-US")} · <Pct n={v} /></span>
            <span className="relative order-3 h-2 min-w-0 basis-full overflow-hidden rounded-r1 bg-surface-2 sm:order-none sm:basis-auto sm:flex-1"><i className={`absolute inset-y-0 left-0 block ${v >= 0 ? "bg-up" : "bg-down"}`} style={{ width: `${Math.max(2, Math.min(100, ((v + 14) / 28) * 100))}%` }} /></span></div>); })}
      </div>
      <div className="race-ctl"><button className="btn sm" type="button" onClick={() => { if (!play && i >= last) setI(0); setPlay(p => !p); }}>{play ? "Pause" : "Play"}</button>
        <label className="sr-only" htmlFor="raceRange">Call</label><input type="range" id="raceRange" min={0} max={last} step={1} value={i} aria-valuetext={labels[i]} onChange={e => { setPlay(false); setI(+e.target.value); }} /></div>
      <p className="small muted">Values are marked at each call with that moment&apos;s oracle prices.{example ? " When live, this replays the real season from its replay file." : ""}</p>
    </div></div>
  );
}

/* ================= Talk to a bot ================= */
export function TalkToBot({ botId, name, dnaSeed }: { botId: string; name: string; dnaSeed?: string | null }) {
  const [msgs, setMsgs] = useState<{ role: "user" | "assistant"; content: string }[]>([]); const [busy, setBusy] = useState(false); const [text, setText] = useState(""); const [note, setNote] = useState<string | null>(null);
  const used = msgs.filter(m => m.role === "user").length, left = Math.max(0, 6 - used);
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); const v = text.trim(); if (!v || busy || left === 0) return;
    const next = [...msgs, { role: "user" as const, content: v }]; setMsgs(next); setText(""); setBusy(true); track("talk_sent");
    try {
      const r = await fetch("/api/site/talk", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ botId, messages: next.slice(-8) }) });
      const j = (await r.json().catch(() => ({}))) as { reply?: string; error?: string };
      if (!r.ok || !j.reply) { setNote(r.status === 429 ? "That's 6 messages for now. Try again in a few minutes." : "The bot can't chat right now."); setMsgs(next); }
      else setMsgs([...next, { role: "assistant", content: j.reply }]);
    } catch { setNote("The bot can't chat right now."); } finally { setBusy(false); }
  };
  return (
    <div className="bf"><div className="card talk">
      <div className="block-head"><div className="row"><ClayPet size={48} bot={{ id: botId, name, dnaSeed }} /><h3>Talk to {name}</h3></div><Badge kind="example">AI · IN CHARACTER</Badge></div>
      <div className="talk-log" aria-live="polite">
        {msgs.length === 0 && <p className="tm assistant">Hi, I&apos;m {name}. Ask me about my last call or what my owner coached me on.</p>}
        {msgs.map((m, k) => <p key={k} className={`tm ${m.role}`}>{m.content}</p>)}{busy && <p className="tm assistant">…</p>}
      </div>
      <form className="row" onSubmit={send}><label className="sr-only" htmlFor="talkIn">Message {name}</label><input className="inp" id="talkIn" maxLength={200} placeholder="Ask something" style={{ flex: "1 1 220px" }} value={text} onChange={e => setText(e.target.value)} disabled={left === 0} /><button className="btn sm" type="submit" disabled={busy || left === 0}>Send</button></form>
      <p className="small muted">{note ? `${note} ` : ""}Replies are written by AI in the bot&apos;s voice, from its public record. A game character trading play money: not advice. {left} messages left.</p>
    </div></div>
  );
}

/* ================= Share card PNG ================= */
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
export function cardSvg({ title, line, stat, seed, hint, example }: { title: string; line: string; stat: string; seed: string; hint: string; example: boolean }) {
  const bot = dnaSvg({ seed, hint, mood: "proud", uid: "card" }).replace("<svg viewBox", '<svg x="70" y="150" width="330" height="340" viewBox');
  const words = line.split(" "), lines: string[] = []; let l = "";
  words.forEach(w => { if ((l + " " + w).trim().length > 38) { lines.push(l.trim()); l = w; } else l += " " + w; }); lines.push(l.trim());
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#0C0D12"/><rect x="40" y="110" width="390" height="420" rx="20" fill="#15161C" stroke="#26272C" stroke-width="2"/>${bot}<text x="460" y="150" font-family="Arial,Helvetica,sans-serif" font-size="22" font-weight="500" fill="#A2A3AC" letter-spacing="3">BOTFOLIO</text><text x="460" y="230" font-family="Arial,Helvetica,sans-serif" font-size="56" font-weight="500" fill="#F3F2EE">${esc(title.slice(0, 34))}</text>${lines.slice(0, 3).map((t, i) => `<text x="460" y="${330 + i * 44}" font-family="Arial,Helvetica,sans-serif" font-size="32" fill="#A2A3AC">${esc(t)}</text>`).join("")}<text x="460" y="480" font-family="Courier New,monospace" font-size="28" font-weight="500" fill="#4CC38A">${esc(stat)}</text>${example ? '<rect x="1010" y="112" width="150" height="40" rx="20" fill="none" stroke="#E8B04A" stroke-width="2"/><text x="1085" y="140" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="20" font-weight="500" fill="#E8B04A">EXAMPLE</text>' : ""}<line x1="40" y1="560" x2="1160" y2="560" stroke="#26272C" stroke-width="2"/><text x="40" y="600" font-family="Arial,Helvetica,sans-serif" font-size="22" fill="#A2A3AC">Play money. Not investment advice. No prizes.</text><text x="1160" y="600" text-anchor="end" font-family="Arial,Helvetica,sans-serif" font-size="22" fill="#A2A3AC">Settled against QIE's official mainnet oracle</text></svg>`;
}
const toPng = (svg: string) => new Promise<Blob>((res, rej) => { const img = new Image(); img.onload = () => { const c = document.createElement("canvas"); c.width = 1200; c.height = 630; c.getContext("2d")!.drawImage(img, 0, 0); c.toBlob(b => (b ? res(b) : rej(new Error("png"))), "image/png"); }; img.onerror = rej; img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); });
export function ShareCardButton(props: Parameters<typeof cardSvg>[0] & { label?: string }) {
  const [url, setUrl] = useState<string | null>(null); const [blob, setBlob] = useState<Blob | null>(null); const [msg, setMsg] = useState("");
  const make = async () => { try { const b = await toPng(cardSvg(props)); setBlob(b); setUrl(URL.createObjectURL(b)); sfx("coin"); track("card_saved"); } catch { setMsg("Couldn't make the image in this browser."); } };
  const name = `botfolio-${props.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}.png`;
  return (
    <div className="bf contents">
      <button className="btn ghost sm" type="button" onClick={make}>{props.label ?? "Save card"}</button>
      {msg && <span className="small down">{msg}</span>}
      {url && <div className="party" role="dialog" aria-modal="true" aria-label="Your card" onClick={e => e.target === e.currentTarget && setUrl(null)}>
        <div className="dex-modal" style={{ display: "block", position: "relative", maxWidth: 640 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={`${props.title} card`} style={{ width: "100%", borderRadius: 4, border: "1px solid var(--line-night)" }} />
          <div className="row" style={{ marginTop: 12 }}><a className="btn accent sm" href={url} download={name}>Download PNG</a>
            <button className="btn sm" type="button" onClick={async () => { try { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob! })]); setMsg("Image copied"); } catch { setMsg("Copy blocked here: use Download."); } }}>Copy image</button>
            <button className="btn ghost sm" type="button" onClick={() => setUrl(null)} autoFocus>Close</button></div>
        </div></div>}
    </div>
  );
}

/* ================= Judges attract mode ================= */
export function Attract({ ids }: { ids: { id: string; name: string; dnaSeed?: string | null }[] }) {
  const [show, setShow] = useState(false);
  const wasShown = useRef(false);
  const overlay = useRef<HTMLDivElement>(null);
  useEffect(() => { const id = setTimeout(() => { try { setShow(sessionStorage.getItem("bf-attract") !== "1"); } catch { setShow(true); } }, 0); return () => clearTimeout(id); }, []);
  const hide = () => {
    setShow(false);
    try { sessionStorage.setItem("bf-attract", "1"); } catch { /* storage blocked */ }
  };
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && hide(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  // The overlay covers the page, so the page underneath must not scroll, take focus or be read while it is up.
  useEffect(() => {
    if (!show) return;
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    const hidden = [...document.body.children].filter(el => el !== overlay.current && !el.hasAttribute("inert"));
    hidden.forEach(el => el.setAttribute("inert", ""));
    return () => { document.body.style.overflow = prev; hidden.forEach(el => el.removeAttribute("inert")); };
  }, [show]);
  // Closing unmounts the focused button; hand focus back to the page once the page is inert-free again.
  useEffect(() => {
    if (show) { wasShown.current = true; return; }
    if (!wasShown.current) return;
    const main = document.querySelector<HTMLElement>("main");
    if (main) { main.tabIndex = -1; main.focus({ preventScroll: true }); }
  }, [show]);
  if (!show) return null;
  // Tab wraps inside the dialog; the page is inert, so without this focus would leave for the browser UI.
  const trap = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab") return;
    const f = e.currentTarget.querySelectorAll<HTMLElement>("button, a[href]");
    const first = f[0], last = f[f.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  // Portalled to body so the page's own subtree can be made inert without taking the overlay with it.
  return createPortal(
    <div className="bf" ref={overlay}><div className="attract" role="dialog" aria-modal="true" aria-labelledby="attract-title" onKeyDown={trap}><div className="attract-in">
      <p id="attract-title" className="attract-title">BotFolio</p><p className="attract-sub">Raise an AI trader in one sentence. Coach it. Let QIE keep score.</p>
      <div className="march" aria-hidden="true">{[...ids, ...ids].map((b, i) => <ClayPet key={i} size={64} bot={b} />)}</div>
      <button className="btn" type="button" autoFocus style={{ "--bg": "var(--on-night)", "--fg": "var(--night)" } as React.CSSProperties} onClick={() => { sfx("start"); track("tour_start"); hide(); setTimeout(() => (document.querySelector<HTMLButtonElement>("[data-tour-play]"))?.click(), 200); }}>Start the tour</button>
      <p className="small mt-4 text-muted-night">90-second tour · or <button type="button" className="linkish" onClick={hide}>skip to the page</button></p>
    </div></div></div>,
    document.body,
  );
}

/* ================= Verify any tx ================= */
interface VerifyAnswer { ok: boolean; found?: boolean; block?: string; to?: string | null; contract?: string | null; status?: string; logs?: number; error?: string; trades?: VerifiedTrade[] }
export function VerifyTx({ explorer }: { explorer: string }) {
  const [v, setV] = useState(""); const [a, setA] = useState<VerifyAnswer | null>(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); const h = v.trim().toLowerCase(); setA(null);
    if (!/^0x[0-9a-f]{64}$/.test(h)) { setMsg("That isn't a tx hash. It should be 0x followed by 64 hex characters."); return; }
    setMsg(""); setBusy(true); track("verify_tx");
    try { const r = await fetch(`/api/site/verify?tx=${h}`, { cache: "no-store" }); setA((await r.json()) as VerifyAnswer); } catch { setA({ ok: false, error: "unreachable" }); } finally { setBusy(false); }
  };
  const steps = a?.ok && a.found ? [
    ["TX", "Transaction found", `Status ${a.status ?? "?"} · ${a.logs ?? 0} event logs`],
    ["BLOCK", "Included on QIE mainnet", `Block ${a.block}`],
    ["TO", a.contract ? `Sent to BotFolio's ${a.contract}` : "Not a BotFolio contract", a.to ?? "contract creation"],
    // Decoded PaperLedger Trade logs: the oracle round and price the contract read itself in this tx.
    ...(a.trades ?? []).map((t, k) => [`TRADE${(a.trades?.length ?? 0) > 1 ? ` ${k + 1}` : ""}`,
      `Bot #${t.botId} ${t.side === "BUY" ? "bought" : "sold"} ${t.asset ?? "an asset"}${t.ownerApproved ? " · signed by its owner" : ""}`,
      `${usd(e8ToNumber(t.priceE8), t.asset ? priceDecimals(t.asset) : 2)} · oracle round ${t.roundId} · price time ${new Date(t.oracleUpdatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false })} IST`]),
  ] : [];
  return (
    <div className="bf"><div className="stack">
      <form className="row" onSubmit={go} noValidate><label className="sr-only" htmlFor="verifyIn">Transaction hash</label><input className="inp mono" id="verifyIn" placeholder="0x…" value={v} onChange={e => setV(e.target.value)} style={{ flex: "1 1 260px" }} autoComplete="off" /><button className="btn accent" type="submit" disabled={busy}>{busy ? "Reading QIE…" : "Trace it"}</button></form>
      <p className="small" aria-live="polite">{msg}{a && !a.ok && "QIE mainnet didn't answer. Try again, or open the explorer directly."}{a?.ok && !a.found && "No transaction with that hash on QIE mainnet."}</p>
      {steps.length > 0 && <ol className="custody">{steps.map(([n, k, d]) => <li key={n} className="lit done"><span className="node">{n}</span><div><div className="k">{k}</div><div className="v mono">{d}</div></div></li>)}</ol>}
      {a?.ok && a.found && <a className="small" href={`${explorer}/tx/${v.trim()}`} target="_blank" rel="noopener">Open it on the explorer</a>}
    </div></div>
  );
}

/* ================= Bot page: evolution + trust gauge ================= */
export function Evolution({ botId, name, dnaSeed, versions }: { botId: string; name: string; dnaSeed?: string | null; versions: { version: number; max_per_coin_bps: number }[] }) {
  const vs = [...versions].sort((a, b) => a.version - b.version);
  if (!vs.length) return null;
  const arrow = <span className="evo-arrow text-muted" aria-hidden="true"><Icon name="arrowRight" size={16} /></span>;
  return (
    <div className="bf"><div className="card"><div className="block-head"><h3>How it evolved</h3><span className="small muted">same DNA, new version</span></div>
      <div className="evo">{vs.map((v, k) => <span key={v.version} style={{ display: "contents" }}>{k > 0 && arrow}<figure><ClayPet size={84} bot={{ id: botId, name, dnaSeed }} version={v.version} mood={k === vs.length - 1 ? "proud" : "smile"} /><figcaption><b>v{v.version}</b><br /><span className="small muted">max {v.max_per_coin_bps / 100}% per coin</span></figcaption></figure></span>)}
        {arrow}<figure className="evo-next"><ClayPet size={84} bot={{ id: botId, name, dnaSeed }} version={vs[vs.length - 1].version + 1} mood="think" /><figcaption><b>v{vs[vs.length - 1].version + 1}?</b><br /><span className="small muted">after you coach it</span></figcaption></figure></div></div></div>
  );
}
export function TrustGauge({ f, total }: { f: [number, number, number, number]; total: number }) {
  const C = 2 * Math.PI * 52, cols = ["var(--accent)", "var(--ink)", "var(--muted)", "var(--line-2)"];
  return (
    <div className="bf"><div className="gauge"><svg viewBox="0 0 140 140" role="img" aria-label={`Trust score ${total} of 1000`}><circle cx="70" cy="70" r="52" fill="none" strokeWidth="14" style={{ stroke: "var(--surface-2)" }} />
      {f.map((v, i) => { const len = (v / 1000) * C; return <circle key={i} cx="70" cy="70" r="52" fill="none" strokeWidth="14" style={{ stroke: cols[i] }} strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-(i * 250 / 1000) * C} transform="rotate(-90 70 70)" />; })}
      <text x="70" y="76" textAnchor="middle" fontWeight="500" fontSize="26" fill="currentColor" style={{ fontFamily: "var(--f-display)" }}>{total}</text></svg>
      <ul className="gauge-key">{["Rules", "Drawdown", "Consistency", "Explains"].map((k, i) => <li key={k}><i style={{ background: cols[i] }} />{k} {f[i]}/250</li>)}</ul></div></div>
  );
}
