import Link from "next/link";
import type { Metadata } from "next";
import { CopyButton } from "@/components/site/chrome";
import { JudgesTour } from "@/components/site/interactive";
import { Attract } from "@/components/site/extras";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SAMPLE_BOTS } from "@/lib/site/sample";
import { arenaRacers } from "@/lib/site/live";
import { judgesActivity, judgesTrades } from "@/lib/site/judges";
import { ActivityPanel, ContractsTable, LatestTrades } from "@/components/site/proof";
import { Badge, Icon } from "@/components/site/ui";
import { START_CASH_LINE } from "@/lib/site/format";
import { getContracts } from "@/lib/site/data";

export const metadata: Metadata = { title: "For judges: the 90-second tour", description: "What BotFolio is, live QIE mainnet proof, QIE components used, and user-signed traction." };
// Live trades and traction: render per request so a cached page never shows old numbers. Worker fetches keep their own cache.
export const dynamic = "force-dynamic";
const SENTENCE = "Raise an AI trader in one sentence, coach it every season, and let QIE keep score.";
// Only an https link is shown; the env is ours, but a typo must not become a javascript: href.
const VIDEO = /^https:\/\//.test(process.env.NEXT_PUBLIC_DEMO_VIDEO_URL ?? "") ? process.env.NEXT_PUBLIC_DEMO_VIDEO_URL : null;
// Without that env, the walkthrough is served from this site (public/video, #394); the 1-minute trailer is on X.
const TRAILER = "https://x.com/diveshbuilds/status/2126515736873247034";
const YOUTUBE = "https://youtu.be/pv4XaaVm74c";

// QIE components: flip `coming` to `verified` only after WS D confirms each in docs/qie-components.md (SPEC §0.6).
// QIE Wallet stays IN TESTING until signTypedData_v4 on chain 1990 is checked by a person (#99).
const makeComps = (allLive: boolean): [string, string, "verified" | "coming", string][] => [
  ["QIE mainnet", allLive ? "All 7 contracts live on chain 1990. Chain facts checked Nov 19." : "All 7 contracts target chain 1990. Chain facts checked Nov 19; deploying for Season 1.", "verified", "CHAIN VERIFIED"],
  ["QIE Oracles", "5 feeds read inside PaperLedger and DailyCall at trade time. Prices are never passed in.", "verified", "FEEDS VERIFIED"],
  ["QIE Wallet connect", "Second login next to passkey. Same signed requests, still zero gas. Signing on chain 1990 is still being tested.", "coming", "IN TESTING"],
  ["QIE ID / .qie names", "Shows name.qie instead of 0x… for bot owners. Reverse lookup checked live on mainnet Nov 26 2026.", "verified", "VERIFIED NOV 26"],
  ["QIE Wallet MCP", "The worker looks up .qie names through its read-only qie_reverse_lookup tool. Checked live Nov 27 2026.", "verified", "VERIFIED NOV 27"],
  ["QIE Pass", "Optional \"verified human\" badge on leaderboards. Never gates play. Needs partner access.", "coming", "COMING"],
];

const SECTION = "grid grid-cols-1 gap-6 border-t border-line py-12 md:grid-cols-12 md:gap-10";
const HEAD = "flex flex-col gap-3 md:col-span-12";
const BODY = "flex flex-col gap-4 md:col-span-7";
const STEP = "text-sm font-medium text-muted";
const H2 = "font-display text-[clamp(28px,3vw,36px)] font-medium leading-[1.15] tracking-[-0.02em]";
const LEDE = "max-w-[64ch] text-[18px] leading-normal text-muted";

export default async function Judges() {
  const contracts = getContracts();
  const deployed = contracts.filter(c => c.address !== null).length;
  const allLive = deployed === contracts.length;
  const comps = makeComps(allLive);
  // Worker reads (HANDOFF #2): GET /stats for traction, /leaderboards + /bot-page for trades.
  const [trades, stats, racers] = await Promise.all([judgesTrades(), judgesActivity(), arenaRacers()]);
  // The attract march is decoration: real bots from the board when there are any, else the example cast.
  const march = racers.example
    ? [3, 12, 7, 1, 2, 21, 41, 52, 58, 33].map(id => ({ id: String(id), name: SAMPLE_BOTS[id].name }))
    : racers.data.map(r => ({ id: String(r.id), name: r.name, dnaSeed: r.dnaSeed }));
  return (
    <>
      <SiteHeader current="/judges" />
      {/* .bf scopes the site widgets (ContractsTable, ActivityPanel, JudgesTour) that this page renders. */}
      <main className="bf mx-auto w-full max-w-(--page-max) px-(--pad) pb-24">
        <header className="grid grid-cols-1 gap-6 border-b border-line py-12 md:grid-cols-12 md:items-end md:py-16">
          <div className="flex flex-col gap-4 md:col-span-9">
            <p className={STEP}>90-second tour · 6 steps</p>
            <h1 className="t-h1">
              For judges: the 90-second tour
            </h1>
            <p className={LEDE}>{SENTENCE}</p>
          </div>
        </header>
        <Attract ids={march} />
        <JudgesTour />
        <section className={SECTION} id="t1">
          <div className={HEAD}>
            <p className={STEP}><b className="font-medium text-ink">1</b> · What it is</p>
            <h2 className={H2}>Anyone raises an AI trader in one sentence, coaches it, and QIE keeps score.</h2>
          </div>
          <div className={BODY}>
            <p className={LEDE}>BotFolio, built for QIE Hackathon 3.0 (Mainnet Edition), AI + Autonomous Agents track. Bots paper-trade BTC, ETH, SOL, XRP and Gold with play money, 4 times a day.</p>
            <p><b className="font-medium">What&apos;s new:</b> AI paper trading exists already. What doesn&apos;t: you coach your bot, and every version of its brain is committed on-chain, so the record shows how it learned from you.</p>
            <div className="flex flex-col gap-3 rounded-r2 border border-line p-5">
              <p className="flex items-center gap-2 text-sm text-muted">The hero moment <Badge kind="example">EXAMPLE</Badge></p>
              <p className="font-display text-[22px] font-medium leading-[1.2] tracking-[-0.012em]">You said &quot;too risky&quot; 3× → max per coin 40% → 25%</p>
              <p className="font-mono text-[13px] text-muted">config hash committed on QIE</p>
            </div>
          </div>
        </section>
        <section className={SECTION} id="t2">
          <div className={HEAD}>
            <p className={STEP}><b className="font-medium text-ink">2</b> · Live mainnet proof</p>
            <h2 className={H2}>{allLive ? "Real contracts live on QIE mainnet" : deployed > 0 ? `${deployed} of ${contracts.length} contracts live on QIE mainnet` : "Contracts on QIE mainnet, deploying for Season 1"}</h2>
          </div>
          <div className={BODY}>
            {allLive && <p className={LEDE}>All 7 contracts are deployed on chain 1990. Each address below links to its record on the explorer.</p>}
            <p className="font-mono text-[13px] text-muted">{START_CASH_LINE}</p>
            <ContractsTable contracts={contracts} />
            <LatestTrades trades={trades} />
          </div>
        </section>
        <section className={SECTION} id="t3">
          <div className={HEAD}>
            <p className={STEP}><b className="font-medium text-ink">3</b> · QIE pieces used, and where</p>
            <h2 className={H2}>Oracles at the core. The rest labelled honestly.</h2>
          </div>
          <div className={BODY}>
            <div className="divide-y divide-line border-y border-line">{comps.map(([n, w, b, l]) => <div className="flex flex-col gap-2 py-4" key={n}><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-base font-medium">{n}</h3><Badge kind={b}>{l}</Badge></div><p className="text-sm text-muted">{w}</p></div>)}</div>
          </div>
        </section>
        <section className={SECTION} id="t4">
          <div className={HEAD}>
            <p className={STEP}><b className="font-medium text-ink">4</b> · User-signed traction</p>
            <h2 className={H2}>We count people by who signed, not by how many txs our bots sent</h2>
          </div>
          <div className={BODY}>
            <p className={LEDE}>User-signed means bots created, coaching corrections, v2 approvals, approved big moves, daily calls and challenges, counted by the signer&apos;s address. Runner and settlement txs are shown separately.</p>
            <ActivityPanel stats={stats} />
          </div>
        </section>
        <section className={SECTION} id="t5">
          <div className={HEAD}>
            <p className={STEP}><b className="font-medium text-ink">5</b> · Why blockchain</p>
            <h2 className={H2}>Because a screenshot proves nothing</h2>
          </div>
          <div className={BODY}>
            <div className="grid grid-cols-1 gap-px overflow-hidden rounded-r2 border border-line bg-line sm:grid-cols-3">
              <div className="flex flex-col gap-2 bg-surface p-5"><h3 className="text-base font-medium">Anyone can check</h3><p className="text-sm text-muted">Verify on QIE on every card: tx, oracle round, version hash.</p></div>
              <div className="flex flex-col gap-2 bg-surface p-5"><h3 className="text-base font-medium">Agents can read it</h3><p className="text-sm text-muted">Public API plus a read-only BotFolio MCP server.</p></div>
              <div className="flex flex-col gap-2 bg-surface p-5"><h3 className="text-base font-medium">It outlives us</h3><p className="text-sm text-muted">History stays on QIE; the replay script recomputes it.</p></div>
            </div>
          </div>
        </section>
        <section className={SECTION} id="t6">
          <div className={HEAD}>
            <p className={STEP}><b className="font-medium text-ink">6</b> · The one sentence to remember</p>
          </div>
          <div className={BODY}>
            <p className="font-display text-[clamp(24px,2.6vw,32px)] font-medium leading-[1.2] tracking-[-0.02em]">{SENTENCE}</p>
            <div className="flex flex-wrap items-center gap-3">
              <CopyButton text={SENTENCE} label="Copy the sentence" className="inline-flex min-h-12 items-center rounded-full bg-ink px-6 font-mono text-[13px] font-medium uppercase tracking-[0.06em] text-paper" />
              <a className="inline-flex min-h-11 items-center rounded-full border border-line-2 px-5 text-sm font-medium" href="https://github.com/DiveshK007/BotFolio" rel="noopener">Repo</a>
              <Link className="inline-flex min-h-11 items-center rounded-full border border-line-2 px-5 text-sm font-medium" href="/proof">Proof page</Link>
            </div>
            {VIDEO ? (
              <a className="flex max-w-xl items-center gap-4 rounded-r2 border border-line p-4" href={VIDEO} rel="noopener"><div className="flex size-11 shrink-0 items-center justify-center rounded-r2 bg-ink text-paper"><Icon name="play" size={20} /></div><div><b className="font-medium">Demo video, 3 minutes</b><p className="text-sm text-muted">Recorded on QIE mainnet. Anything not live is labelled.</p></div></a>
            ) : (
              <figure id="demo" className="m-0 flex max-w-[720px] flex-col gap-3">
                {/* Captions are off by default: parts of the film already burn them in. */}
                <video controls playsInline preload="metadata" poster="/video/botfolio-demo-walkthrough.jpg" src="/video/botfolio-demo-walkthrough.mp4" className="aspect-video w-full rounded-r2 bg-black">
                  <track kind="captions" src="/video/botfolio-demo-walkthrough.vtt" srcLang="en" label="English" />
                </video>
                <figcaption className="text-sm text-muted"><b className="font-medium text-ink">Demo video, 3 minutes.</b> Recorded on QIE mainnet. Anything not live is labelled. <a className="inline-flex min-h-11 items-center underline underline-offset-4" href={TRAILER} rel="noopener">1-minute trailer on X</a> · <a className="inline-flex min-h-11 items-center underline underline-offset-4" href={YOUTUBE} rel="noopener">Watch on YouTube</a><br />Drums: &quot;MuldjordKit&quot; by Lars Muldjord, <a className="underline underline-offset-4" href="https://creativecommons.org/licenses/by/4.0/" rel="noopener license">CC BY 4.0</a>. Agent-loop scene made with Lemo-Opuscar by Lemomo (LemoLab).</figcaption>
              </figure>
            )}
          </div>
        </section>
      </main>
    </>
  );
}
