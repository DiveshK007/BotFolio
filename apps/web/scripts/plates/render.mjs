// Renders the six "How it works" plates to public/plates/how-1.png ... how-6.png (1000x1250, 4:5)
// plus public/plates/how-plates.json (alt text, step title, kv facts, dither seed).
//
//   cd apps/web && node --experimental-strip-types scripts/plates/render.mjs
//   PW=/path/to/node_modules/playwright-core node --experimental-strip-types scripts/plates/render.mjs
//
// Plate 2 draws the real pet from lib/dna.ts, so re-run after the pet art changes.
// Every figure comes from components/site/HowDrum.tsx (COPY), components/site/demos.tsx (CoachDemo), lib/sentence.ts,
// lib/site/sample.ts or SPEC.md; sample values are tagged EXAMPLE on the plate itself.

import { createRequire } from "node:module";
import { brotliDecompressSync } from "node:zlib";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { dnaSvg, dnaTraits, sentenceSeed } from "../../lib/dna.ts";
import { EXAMPLE_SENTENCES } from "../../lib/sentence.ts";

const here = dirname(fileURLToPath(import.meta.url));
const web = resolve(here, "../..");
const out = join(web, "public/plates");
mkdirSync(out, { recursive: true });

// playwright-core is not a project dependency: take it from $PW, the dev machine's npx cache, or a global install.
const require = createRequire(import.meta.url);
const PW_CANDIDATES = [process.env.PW, "/home/dj/.npm/_npx/9833c18b2d85bc59/node_modules/playwright-core", "playwright-core", "playwright"].filter(Boolean);
const pw = PW_CANDIDATES.map((p) => { try { return require(p); } catch { return null; } }).find(Boolean);
if (!pw) throw new Error(`playwright-core not found. Set PW=/abs/path/to/node_modules/playwright-core (tried: ${PW_CANDIDATES.join(", ")})`);

/* ---------------------------------------------------------------- fonts */
// Geist + Geist Mono woff2 from next/font's output in .next/static/media (or GEIST / GEIST_MONO env paths).
// The files are hashed, so read each one's name table: WOFF2 tables are one brotli stream after the directory.
function woffFamily(buf) {
  const total = buf.readUInt32BE(20), tables = buf.readUInt16BE(12);
  for (let off = 48; off < 48 + tables * 20; off++) {
    let raw;
    try { raw = brotliDecompressSync(buf.subarray(off, off + total)); } catch { continue; }
    if (raw.length < 1000) continue;
    const has = (s) => raw.includes(Buffer.from(s, "utf16le").swap16());
    return has("Geist Mono") ? "mono" : has("Geist") ? "sans" : null;
  }
  return null;
}
function findFonts() {
  const pick = { sans: process.env.GEIST, mono: process.env.GEIST_MONO };
  const media = join(web, ".next/static/media");
  if ((!pick.sans || !pick.mono) && existsSync(media)) {
    // Largest file per family is the latin subset (next/font preloads it, ".p.woff2").
    const files = readdirSync(media).filter((f) => f.endsWith(".woff2")).map((f) => join(media, f))
      .map((p) => ({ p, buf: readFileSync(p) })).sort((a, b) => b.buf.length - a.buf.length);
    for (const { p, buf } of files) { const fam = woffFamily(buf); if (fam && !pick[fam]) pick[fam] = p; }
  }
  return pick;
}
const fontPaths = findFonts();
const face = (family, path) => path ? `@font-face{font-family:"${family}";src:url(data:font/woff2;base64,${readFileSync(path).toString("base64")}) format("woff2");font-weight:100 900}` : "";
if (!fontPaths.sans || !fontPaths.mono) console.warn("Geist woff2 not found (run the dev server once, or set GEIST / GEIST_MONO): falling back to system sans/mono.");

/* ---------------------------------------------------------------- tokens */
const W = 1000, H = 1250;
// Night-desk tokens (DESIGN.md). Hairlines are 2px here: the plate is shown at roughly half size.
const C = { ground: "#F4F4F8", card: "#FFFFFF", ink: "#0A0B14", muted: "#5B6070", line: "#CDCEDA", accent: "#2B50FF", g1: "#FFC93C", g2: "#FF5C7A", g3: "#4C5BFF" };
const SENTENCE = EXAMPLE_SENTENCES[0]; // "Careful like my dad, loves gold" (SPEC §2.1)
const BOT = "Gold Guru"; // lib/site/sample.ts bot 12, persona "Careful like my dad, loves gold"
const TX = `0x${"e0a1".padEnd(60, "0")}0001`; // same EXAMPLE pattern as demos.tsx exHash()
const CFG = `0x${"c0f1".padEnd(60, "0")}0002`;
const GOLD_FEED = "0x9aD0199a67588ee293187d26bA1BE61cb07A214c"; // SPEC §0.2, real
const short = (h) => `${h.slice(0, 6)}…${h.slice(-4)}`;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const css = `
${face("Geist", fontPaths.sans)}${face("Geist Mono", fontPaths.mono)}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:${C.ground};color:${C.ink};
  font-family:Geist,ui-sans-serif,system-ui,sans-serif;-webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums}
.mono{font-family:"Geist Mono",ui-monospace,monospace}
.plate{position:relative;width:${W}px;height:${H}px;padding:64px;display:flex;flex-direction:column}
.cap{display:flex;justify-content:space-between;font:400 20px/24px "Geist Mono",ui-monospace,monospace;color:${C.muted};letter-spacing:.02em}
.cap.top{padding-bottom:16px;border-bottom:2px solid ${C.ink}}
.cap.foot{margin-top:auto;padding-top:16px;border-top:2px solid ${C.ink}}
h1{margin-top:40px;font-weight:500;font-size:64px;line-height:72px;letter-spacing:-.035em}
.art{position:relative;margin-top:48px;height:800px}
.card{background:${C.card};border:2px solid ${C.ink};border-radius:8px}
.label{font:500 20px/24px "Geist Mono",ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase;color:${C.muted}}
.tag{display:inline-block;vertical-align:middle;font:500 16px/20px "Geist Mono",ui-monospace,monospace;letter-spacing:.08em;
  padding:2px 8px;border:2px dashed ${C.ink};border-radius:4px;color:${C.ink};background:${C.card}}
.chip{display:inline-block;font:400 24px/32px Geist,sans-serif;padding:8px 16px;border:2px solid ${C.line};border-radius:8px;background:${C.card}}
.chip.on{border-color:${C.ink}}
.chip.fill{background:${C.ink};color:${C.card};border-color:${C.ink}}
.btn{display:inline-flex;align-items:center;justify-content:center;height:88px;padding:0 40px;border-radius:8px;
  font:500 24px/1 "Geist Mono",monospace;letter-spacing:.06em;text-transform:uppercase}
.btn.primary{background:${C.ink};color:${C.card}}
.btn.ghost{border:2px solid ${C.ink};background:${C.card}}
.muted{color:${C.muted}}
.row{display:flex;align-items:center;gap:16px}
.kv{display:grid;grid-template-columns:200px 1fr;align-items:baseline;padding:16px 0;border-bottom:2px solid ${C.line};font-size:26px;line-height:32px}
.kv:first-child{border-top:2px solid ${C.line}}
.kv .k{font:500 18px/24px "Geist Mono",monospace;letter-spacing:.06em;text-transform:uppercase;color:${C.muted}}
.code{font:400 24px/36px "Geist Mono",monospace}
svg{display:block}
`;

const plate = (n, title, art, foot) => `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>
<main class="plate">
  <div class="cap top"><span>step ${String(n).padStart(2, "0")} of 06</span><span>botfolio · how it works</span></div>
  <h1>${esc(title)}</h1>
  <section class="art">${art}</section>
  <div class="cap foot"><span>${esc(foot)}</span><span>play money</span></div>
</main></body></html>`;
const tag = (t = "EXAMPLE") => `<span class="tag">${t}</span>`;

/* ---------------------------------------------------------------- 1 One sentence */
// The composer as a numbered diagram: one line, or tap an example, one button, what comes back.
function one() {
  const step = (i, top, body) => `
    <div style="position:absolute;left:0;top:${top}px;width:48px" class="mono"><span style="display:block;width:48px;height:48px;border:2px solid ${C.ink};border-radius:24px;background:${C.ground};font:500 18px/44px 'Geist Mono',monospace;text-align:center">${String(i).padStart(2, "0")}</span></div>
    <div style="position:absolute;left:88px;right:0;top:${top}px">${body}</div>`;
  return `
    <div style="position:absolute;left:23px;top:24px;height:640px;border-left:2px solid ${C.ink}"></div>
    ${step(1, 0, `<p class="label" style="line-height:48px">Describe your bot in one sentence</p>
      <div class="card" style="margin-top:16px;height:184px;padding:28px 32px;font:400 44px/56px Geist,sans-serif;letter-spacing:-.02em">${esc(SENTENCE)}<span style="display:inline-block;width:3px;height:48px;background:${C.ink};vertical-align:-8px;margin-left:4px"></span></div>`)}
    ${step(2, 296, `<p class="label" style="line-height:48px">Or tap an example</p>
      <div style="margin-top:12px;display:flex;flex-wrap:wrap;gap:12px">${EXAMPLE_SENTENCES.map((s, k) => `<span class="chip${k === 0 ? " on" : ""}">${esc(s)}</span>`).join("")}</div>`)}
    ${step(3, 512, `<div class="row"><span class="btn primary">Make my bot</span><span class="muted" style="font-size:24px;line-height:32px">one passkey tap next</span></div>`)}
    ${step(4, 664, `<p class="label" style="line-height:48px">The AI returns</p>
      <div style="margin-top:12px;display:flex;flex-wrap:wrap;gap:12px">${["a name", "a personality", "rules in plain words", "two limits you can drag"].map((s) => `<span class="chip">${s}</span>`).join("")}</div>`)}`;
}

/* ---------------------------------------------------------------- 2 A bot is born */
function two() {
  const seed = sentenceSeed(SENTENCE), t = dnaTraits(seed, SENTENCE);
  const pet = dnaSvg({ seed, hint: SENTENCE, uid: "plate2" }).replace("<svg ", `<svg width="336" height="347" `);
  const floor = 388, s = 336 / 120; // pet shadow (viewBox y 116) sits on the floor
  const ticks = Array.from({ length: 23 }, (_, k) => `<line x1="${k * 39.6}" x2="${k * 39.6}" y1="0" y2="${k % 5 ? 8 : 16}" stroke="${C.ink}" stroke-width="2"/>`).join("");
  const trait = (k, v) => `<div class="kv" style="grid-template-columns:140px 1fr;padding:10px 0;font-size:24px"><span class="k">${k}</span><span class="mono">${v}</span></div>`;
  const slider = (top, label, value, lo, hi, steps, at, fmt) => {
    const w = 872, x = (v) => ((v - lo) / (hi - lo)) * w;
    const tk = Array.from({ length: steps }, (_, k) => lo + (k * (hi - lo)) / (steps - 1)).map((v) => `<line x1="${x(v)}" x2="${x(v)}" y1="20" y2="36" stroke="${C.ink}" stroke-width="2"/>`).join("");
    return `<div style="position:absolute;left:0;right:0;top:${top}px">
      <div class="row" style="justify-content:space-between"><span style="font-size:26px">${label}</span><span class="row" style="gap:12px">${tag()}<span class="mono" style="font-size:28px">${fmt(value)}</span></span></div>
      <svg width="${w}" height="64" style="margin-top:12px;overflow:visible"><line x1="0" x2="${w}" y1="28" y2="28" stroke="${C.ink}" stroke-width="2"/>${tk}
        <rect x="${x(at) - 12}" y="16" width="24" height="24" rx="4" fill="${C.ink}"/>
        <text x="0" y="62" font-family="Geist Mono" font-size="18" fill="${C.muted}">${fmt(lo)}</text><text x="${w}" y="62" text-anchor="end" font-family="Geist Mono" font-size="18" fill="${C.muted}">${fmt(hi)}</text></svg></div>`;
  };
  return `
    <div style="position:absolute;left:8px;top:${floor - 116 * s}px">${pet}</div>
    <svg style="position:absolute;left:0;top:${floor}px" width="872" height="20"><line x1="0" x2="872" y1="1" y2="1" stroke="${C.ink}" stroke-width="2"/>${ticks}</svg>
    <div style="position:absolute;left:400px;right:0;top:0">
      <p class="label">Name</p>
      <div class="card row" style="margin-top:8px;height:64px;padding:0 20px;justify-content:space-between;font-size:30px">${BOT}${tag()}</div>
      <p class="label" style="margin-top:28px;margin-bottom:8px">Drawn from the sentence</p>
      ${trait("body", t.body)}${trait("eyes", t.eyes)}${trait("antenna", t.ant)}${trait("extra", t.acc)}
    </div>
    ${slider(452, "Max per coin", 40, 10, 50, 9, 40, (v) => `${v}%`)}
    ${slider(600, "Max trades per day", 6, 1, 8, 8, 6, String)}
    <div style="position:absolute;left:0;right:0;top:752px">
      <p class="code">BotRegistry.createBot(personaHash, 4000, 6)</p>
      <p class="muted" style="font-size:24px;line-height:32px;margin-top:4px">signed by you · sent by our relayer · gas on us</p>
    </div>`;
}

/* ---------------------------------------------------------------- 3 Oracle-priced trade */
// Five feeds (SPEC §0.2) braided into one trade: Gold sets the price, the others feed the max-per-coin check.
function three() {
  const feeds = [["BTC", "BTC / USDT", 50887, "4m", "30 min"], ["ETH", "ETH / USDT", 31204, "9m", "30 min"], ["SOL", "SOL / USDT", 22918, "6m", "30 min"], ["XRP", "XRP / USDT", 27740, "12m", "30 min"], ["Gold", "Gold / USD", 14811, "1h 52m", "6 h"]];
  const y0 = 56, rh = 76, dotX = 820, meet = [436, 588];
  const rows = feeds.map(([a, pair, round, age, max], i) => `
    <div style="position:absolute;left:0;width:796px;top:${y0 + i * rh}px;height:${rh}px;display:grid;grid-template-columns:120px 200px 1fr 150px;align-items:center;border-bottom:2px solid ${C.line}">
      <span style="font-size:32px;font-weight:500">${a}</span><span class="mono muted" style="font-size:20px">${pair}</span>
      <span class="mono" style="font-size:22px">round ${round} · ${age} old</span><span class="mono muted" style="font-size:20px;text-align:right">max ${max}</span></div>`).join("");
  // Each strand runs right of the lower rows' dots (top row outermost), drops below the table, then braids into the card.
  const strands = feeds.map((_, i) => {
    const y = y0 + i * rh + rh / 2, x = 864 - i * 8;
    return `<circle cx="${dotX}" cy="${y}" r="6" fill="${C.ink}"/><path d="M${dotX} ${y} H${x - 12} Q${x} ${y} ${x} ${y + 12} V${y0 + 5 * rh + 16} C${x} ${meet[1] - 40} ${meet[0] + 60 + (i - 2) * 36} ${meet[1] - 96} ${meet[0]} ${meet[1]}" fill="none" stroke="url(#strand)" stroke-width="4" stroke-linecap="round"/>`;
  }).join("");
  return `
    <div style="position:absolute;left:0;width:796px;top:0;display:grid;grid-template-columns:120px 200px 1fr 150px;align-items:center;height:40px">
      <span class="label">Feed</span><span class="label">Pair</span><span class="row" style="gap:12px"><span class="label">Round · age</span>${tag()}</span><span class="label" style="text-align:right">Max age</span></div>
    ${rows}
    <svg style="position:absolute;left:0;top:0" width="872" height="800">
      <defs><linearGradient id="strand" gradientUnits="userSpaceOnUse" x1="${dotX}" y1="${y0}" x2="${meet[0]}" y2="${meet[1]}">
        <stop offset="0" stop-color="${C.g1}"/><stop offset=".5" stop-color="${C.g2}"/><stop offset="1" stop-color="${C.g3}"/></linearGradient></defs>
      ${strands}</svg>
    <div class="card" style="position:absolute;left:0;right:0;top:${meet[1]}px;height:212px;padding:28px 32px">
      <div class="row" style="justify-content:space-between"><span class="mono" style="font-size:22px">PaperLedger.executeBatch · latestRoundData()</span>${tag()}</div>
      <p style="margin-top:20px;font-size:52px;line-height:60px;font-weight:500;letter-spacing:-.03em">Put 40% in Gold</p>
      <p class="muted" style="margin-top:12px;font-size:24px;line-height:32px">Price read inside the contract, never passed in. Stale feed: skip and hold.</p>
    </div>`;
}

/* ---------------------------------------------------------------- 4 You coach it */
// demos.tsx CoachDemo, step 0 and 1, told as a timeline.
function four() {
  const node = (top, who, body, h) => `
    <span style="position:absolute;left:12px;top:${top + 4}px;width:24px;height:24px;border-radius:12px;background:${C.ink}"></span>
    <div style="position:absolute;left:72px;right:0;top:${top}px;height:${h}px"><p class="label" style="line-height:32px">${who}</p><div style="margin-top:12px">${body}</div></div>`;
  return `
    <div style="position:absolute;left:23px;top:16px;height:624px;border-left:2px solid ${C.ink}"></div>
    ${node(0, "Gold Guru · 21:00 call", `<div class="card row" style="padding:24px 28px;justify-content:space-between"><span style="font-size:32px;font-weight:500">Put 40% in Gold</span>${tag()}</div>`, 160)}
    ${node(208, "You tap bad call, pick a reason", `<div class="row" style="gap:12px">
      ${["too risky", "too timid", "wrong coin", "sold too early"].map((c, k) => `<span class="chip${k === 0 ? " fill" : ""}">${c}</span>`).join("")}</div>`, 140)}
    ${node(400, `${BOT} replies`, `<div class="card row" style="padding:24px 28px;justify-content:space-between;gap:24px;border-color:${C.line}"><span style="font-size:28px;line-height:36px">“Fair. Smaller Gold bets next season.”</span>${tag()}</div>`, 160)}
    ${node(608, "On QIE", `<p class="code">SeasonLedger.recordCorrection</p>
      <div class="row" style="margin-top:12px;gap:20px"><span class="row" style="gap:8px">${[0, 1, 2].map(() => `<i style="width:16px;height:16px;border-radius:8px;background:${C.ink}"></i>`).join("")}</span>
      <span style="font-size:26px">“too risky” 3× this season · signed by you</span></div>`, 160)}`;
}

/* ---------------------------------------------------------------- 5 New version on-chain */
// SPEC §2.3 step 3-4: the diff, the approval, the commitVersion call. Blue marks only the changed value.
function five() {
  const blue = (v) => `<span style="color:${C.accent}">${v}</span>`;
  const arg = (k, v) => `<div style="display:grid;grid-template-columns:260px 1fr"><span class="muted">${k}</span><span>${v}</span></div>`;
  return `
    <div class="row" style="justify-content:space-between"><span class="label">Season 1 close · v1 to v2</span>${tag()}</div>
    <p style="margin-top:20px;font-size:30px;line-height:40px">You said “too risky” 3×</p>
    <div class="card mono" style="margin-top:20px;padding:20px 28px;font-size:28px;line-height:48px">
      <div class="muted"><span style="display:inline-block;width:40px">−</span><span style="text-decoration:line-through">max per coin 40%</span></div>
      <div><span style="display:inline-block;width:40px">+</span>max per coin ${blue("25%")}</div>
      <div class="muted"><span style="display:inline-block;width:40px"></span>max trades per day 6</div>
    </div>
    <div class="row" style="margin-top:28px"><span class="btn primary">Approve v2</span><span class="muted" style="font-size:24px;line-height:32px">or keep v1 · no answer by 08:30, v1 stays</span></div>
    <div style="margin-top:40px;border-top:2px solid ${C.line};padding-top:28px" class="code">
      <p>SeasonLedger.commitVersion(</p>
      <div style="padding-left:40px">${arg("botId", "12")}${arg("version", "2")}${arg("hash", short(CFG))}${arg("maxPerCoinBps", blue("2500"))}${arg("maxTradesPerDay", "6")}</div>
      <p>)</p>
      <p class="muted" style="margin-top:16px;font-size:22px">every version stays inside 10–50% and 1–8 trades a day</p>
    </div>`;
}

/* ---------------------------------------------------------------- 6 Anyone verifies */
function six() {
  const steps = [["Open the tx", "on mainnet.qie.digital"], ["Compare the hash", "config hash on the card = VersionCommitted"], ["Read the oracle round", `getRoundData(14811) on Gold feed ${short(GOLD_FEED)}`]];
  return `
    <div class="card" style="overflow:hidden">
      <div class="row mono" style="justify-content:space-between;padding:16px 24px;border-bottom:2px solid ${C.ink};font-size:22px"><span>mainnet.qie.digital/tx/${short(TX)}</span>${tag()}</div>
      <div style="padding:0 24px">
        <div class="kv" style="border-top:0"><span class="k">Contract</span><span class="mono" style="font-size:24px">PaperLedger.executeBatch</span></div>
        <div class="kv"><span class="k">Event</span><span>Trade · bot 12 · Gold · buy</span></div>
        <div class="kv"><span class="k">Oracle round</span><span class="mono" style="font-size:24px">14811 · Gold / USD</span></div>
        <div class="kv" style="border-bottom:0"><span class="k">Price from</span><span>QIE oracle, read inside the contract</span></div>
      </div>
    </div>
    <p class="label" style="margin-top:40px">Check it yourself</p>
    ${steps.map(([t, d], k) => `<div style="display:grid;grid-template-columns:72px 1fr;padding:16px 0;border-bottom:2px solid ${C.line}${k ? "" : `;border-top:2px solid ${C.line};margin-top:12px`}">
      <span class="mono" style="font-size:28px;line-height:36px">${k + 1}</span><div><p style="font-size:30px;line-height:36px;font-weight:500">${t}</p><p class="muted mono" style="font-size:20px;line-height:28px;margin-top:4px">${esc(d)}</p></div></div>`).join("")}
    <p style="margin-top:32px;font-size:28px;line-height:38px">“This trade was priced by QIE’s oracle round 14811, not by us.”</p>`;
}

/* ---------------------------------------------------------------- manifest */
// Titles and facts track HowDrum.tsx COPY and SPEC (§2.1, §2.3, §4.2-4.4, §10.1). Keep them in step when the copy changes.
const PLATES = [
  { title: "One sentence", draw: one, foot: "you type one line, the AI does the rest",
    alt: "Diagram of the composer: the sentence 'Careful like my dad, loves gold' typed in a box, three example sentences to tap, a Make my bot button, and what the AI returns: a name, a personality, rules in plain words and two limits.",
    facts: [["Who acts", "You"], ["What you give", "One sentence, or tap an example"], ["What comes back", "Name, personality, rules in plain words, two limits"], ["Limits", "Max per coin 10–50%, max trades per day 1–8"], ["On-chain yet", "Nothing until you launch"]] },
  { title: "A bot is born", draw: two, foot: "same sentence, same pet",
    alt: "The pet drawn from the example sentence standing on a ruled floor, named Gold Guru (example), with its traits listed, two limit sliders set to 40% max per coin and 6 trades per day (example), and the BotRegistry.createBot call.",
    facts: [["Who acts", "You, with one passkey tap"], ["Where it runs", "BotRegistry on QIE mainnet"], ["What is recorded", "Persona hash and both limits"], ["Gas", "Sent by our relayer, never paid by you"], ["Wallet", "Created quietly, no seed phrase"]] },
  { title: "Oracle-priced trade", draw: three, foot: "settled against QIE's official mainnet oracle",
    alt: "Five oracle feeds, BTC, ETH, SOL, XRP and Gold, each with an example round and age, braided by one coloured strand into a single trade: Put 40% in Gold, priced inside the contract.",
    facts: [["Who acts", "The runner, 09:00, 13:00, 17:00, 21:00 IST"], ["Where it runs", "PaperLedger on QIE mainnet"], ["Price", "Read inside the contract with latestRoundData()"], ["What is recorded", "Trade with price, oracle round and update time"], ["Stale feed", "Max age 30 min crypto, 6 h gold: skip and hold"]] },
  { title: "You coach it", draw: four, foot: "each correction is a small tx you sign",
    alt: "A timeline: the bot's 21:00 call to put 40% in Gold, your bad call with the four reason chips and too risky chosen, the bot's one-line reply (example), and the SeasonLedger.recordCorrection record, too risky three times this season.",
    facts: [["Who acts", "You"], ["Reasons", "Too risky, too timid, wrong coin, sold too early"], ["Where it runs", "SeasonLedger.recordCorrection"], ["What is recorded", "Your chip and a hash of your note"], ["Signed by", "Your passkey, relayed by us"]] },
  { title: "New version on-chain", draw: five, foot: "every change tied to your feedback",
    alt: "A season-close diff: you said too risky three times, so max per coin changes from 40% to 25%, highlighted in blue. An Approve v2 button and the SeasonLedger.commitVersion call with an example config hash.",
    facts: [["Who acts", "The bot proposes, you approve"], ["Where it runs", "SeasonLedger.commitVersion"], ["What is recorded", "Version, config hash and new limits"], ["Bounds", "Every version stays inside 10–50% and 1–8"], ["No answer", "Not approved by 08:30, the bot keeps its version"]] },
  { title: "Anyone verifies", draw: six, foot: "public API and MCP server read the same record",
    alt: "An explorer-style record on mainnet.qie.digital for an example trade tx, with contract, event, oracle round and price source, and three steps to check it: open the tx, compare the hash, read the oracle round.",
    facts: [["Who acts", "Anyone"], ["Where", "mainnet.qie.digital, public API, MCP server"], ["What to check", "Tx, oracle round, config hash"], ["Proof", "Settled against QIE's official mainnet oracle"]] },
];

/* ---------------------------------------------------------------- render */
const browser = await pw.chromium.launch({ headless: true });
try {
  const tab = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  for (const [i, p] of PLATES.entries()) {
    await tab.setContent(plate(i + 1, p.title, p.draw(), p.foot), { waitUntil: "load" });
    await tab.evaluate(() => document.fonts.ready);
    const file = join(out, `how-${i + 1}.png`);
    await tab.screenshot({ path: file });
    const png = readFileSync(file);
    assert.equal(png.readUInt32BE(16), W, `${file} width`); // IHDR width/height: the size contract
    assert.equal(png.readUInt32BE(20), H, `${file} height`);
    console.log("plate", file);
  }
} finally {
  await browser.close();
}

const manifest = PLATES.map((p, i) => ({
  id: `how-${i + 1}`, file: `/plates/how-${i + 1}.png`, width: W, height: H, step: i + 1, title: p.title, alt: p.alt,
  facts: p.facts.map(([label, value]) => ({ label, value })),
  ditherSeed: 1990 + i, // QIE chain id + step: stable per plate so a re-render dithers the same
}));
for (const m of manifest) assert.ok(m.facts.length >= 3 && m.facts.length <= 5, `${m.id}: 3 to 5 facts`);
writeFileSync(join(out, "how-plates.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log("manifest", join(out, "how-plates.json"), fontPaths.sans && fontPaths.mono ? "(Geist)" : "(system fonts)");
