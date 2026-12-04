import type { Metadata } from "next";
import { SiteHeader } from "@/components/site/SiteHeader";
import { CountUp } from "@/components/motion/CountUp";
import { istTime } from "@/lib/bot-record";
import { fetchStats, SYSTEM_KINDS, USER_ACTIONS, type ActivityStats } from "@/lib/stats";

export const metadata: Metadata = {
  title: "Stats",
  description: "BotFolio activity on QIE mainnet: actions users signed themselves, counted by signer, and our system txs shown apart.",
};

// Live counts: render per request so a cached page never shows old numbers. The worker fetch keeps its own 60 s cache.
export const dynamic = "force-dynamic";

const SECTION = "grid grid-cols-1 gap-6 border-t border-line py-12 md:grid-cols-12 md:gap-10";
const HEAD = "font-display text-[clamp(28px,3vw,36px)] font-medium leading-[1.15] tracking-[-0.02em] md:col-span-4";
const BODY = "flex min-w-0 flex-col gap-4 md:col-span-8";
const LIST = "divide-y divide-line border-y border-line";
const n = (v: number) => v.toLocaleString("en-US");
const NOT_LIVE_TILES = ["Wallets that created a bot", "User-signed txs", "Active wallets, last 30 days", "Wallets active in 2+ seasons", "Active wallets, last 7 days", "Wallets that signed anything"];

// SPEC §11 user-signed tx metric (#92). Server-rendered from the worker's public GET /stats (#107).
export default async function StatsPage() {
  const result = await fetchStats();
  return (
    <>
      <SiteHeader current="/stats" />
      <main className="mx-auto w-full max-w-[1280px] px-4 pb-24 sm:px-8 min-h-[calc(100svh-160px)]">
        <header className="grid grid-cols-1 gap-6 border-b border-line py-12 md:grid-cols-12 md:items-end md:py-16">
          <div className="flex flex-col gap-4 md:col-span-9">
            <h1 className="font-display text-[clamp(32px,4.6vw,56px)] font-medium leading-[1.04] tracking-[-0.035em]">
              Stats
            </h1>
            <p className="max-w-[64ch] text-[18px] leading-normal text-muted">
              What happens on QIE mainnet, in two separate piles. <b className="font-medium text-ink">User-signed</b> are actions a person signed with their own
              wallet. <b className="font-medium text-ink">System</b> are txs our runner and committer send. We never add the two together.
            </p>
          </div>
        </header>
        {result.kind === "ok" ? (
          <StatsView stats={result.stats} />
        ) : (
          <section aria-labelledby="status" className={SECTION}>
            <div className={HEAD}><h2 id="status">{result.kind === "not_live" ? "Stats aren't live yet" : "We couldn't load the stats"}</h2></div>
            <div className={BODY}>
              <p className="max-w-[64ch] text-muted">
                {result.kind === "not_live"
                  ? "They go live with the contracts on QIE mainnet. Check back soon."
                  : "The numbers didn't come back. Try again in a minute. Every tx is on QIE mainnet either way."}
              </p>
              {result.kind === "not_live" && (
                // Same tiles as the live view, with no number in them: nothing is counted until the contracts are live.
                <ul aria-label="Metrics, not live yet" className="grid grid-cols-2 gap-px overflow-hidden rounded-r2 border border-line bg-line sm:grid-cols-3">
                  {NOT_LIVE_TILES.map(label => (
                    <li key={label} className="flex flex-col gap-2 bg-surface p-5">
                      <span className="font-display text-[clamp(24px,3vw,32px)] font-medium leading-none tracking-[-0.02em] text-muted">Not live yet</span>
                      <span className="text-sm text-muted">{label}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}
        <HowWeCount />
      </main>
    </>
  );
}

function Tile({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col gap-2 bg-surface p-5">
      <CountUp to={value} className="font-display text-[clamp(32px,4vw,48px)] font-medium leading-none tracking-[-0.03em] tabular-nums" />
      <span className="text-sm text-muted">{label}</span>
    </div>
  );
}

function StatsView({ stats }: { stats: ActivityStats }) {
  const u = stats.userSigned;
  return (
    <>
      <section aria-labelledby="user" className={SECTION}>
        <h2 id="user" className={HEAD}>User-signed</h2>
        <div className={`${BODY} gap-6 md:col-span-8`}>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-r2 border border-line bg-line sm:grid-cols-3">
          <Tile value={u.byAction.createBot.wallets} label="Wallets that created a bot" />
          <Tile value={u.txs} label="User-signed txs" />
          <Tile value={u.active30d} label="Active wallets, last 30 days" />
          <Tile value={u.recurring} label="Wallets active in 2+ seasons" />
          <Tile value={u.active7d} label="Active wallets, last 7 days" />
          <Tile value={u.signers} label="Wallets that signed anything" />
        </div>
        <ul className={LIST}>
          {USER_ACTIONS.map(({ key, label }) => (
            <li key={key} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm">
              <span>{label}</span>
              <span className="shrink-0 text-right font-mono tabular-nums">
                <b className="font-medium">{n(u.byAction[key].txs)}</b> <span className="text-muted">· {n(u.byAction[key].wallets)} wallets</span>
              </span>
            </li>
          ))}
        </ul>
        </div>
      </section>

      <section aria-labelledby="system" className={SECTION}>
        <div className={HEAD}><h2 id="system">System</h2></div>
        <div className={BODY}>
        <p className="text-sm text-muted">Sent by our own keys. This is not user activity.</p>
        <ul className={LIST}>
          {SYSTEM_KINDS.map(({ key, label }) => (
            <li key={key} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm">
              <span>{label}</span>
              <b className="font-mono font-medium tabular-nums">{n(stats.system.byKind[key])}</b>
            </li>
          ))}
          <li className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm font-medium">
            <span>All system txs</span>
            <span className="font-mono tabular-nums">{n(stats.system.txs)}</span>
          </li>
        </ul>
        </div>
      </section>
      <p className="font-mono text-xs text-muted">Counted at {istTime(stats.asOf)}. Updates every minute.</p>
    </>
  );
}

function HowWeCount() {
  return (
    <section aria-labelledby="how" className={`${SECTION} text-sm`}>
      <h2 id="how" className={HEAD}>How we count</h2>
      <div className={BODY}>
      <p className="max-w-[64ch] text-muted">
        Every number counts contract events our indexer read from QIE mainnet, so you can recount them from the chain. A user is the wallet each
        contract checked as the signer (<code className="font-mono">_msgSender</code>, the bot&apos;s owner). It is never the address that paid the gas,
        which is our relayer. House bots are left out because the admin key owns them.
      </p>
      <dl className={`${LIST} [&>div]:py-3`}>
        {USER_ACTIONS.map(({ key, label, counts }) => (
          <div key={key}>
            <dt className="font-medium">{label}</dt>
            <dd className="text-sm text-muted">{counts}</dd>
          </div>
        ))}
        {SYSTEM_KINDS.map(({ key, label, counts }) => (
          <div key={key}>
            <dt className="font-medium">{label} (system)</dt>
            <dd className="text-sm text-muted">{counts}</dd>
          </div>
        ))}
      </dl>
      <p className="max-w-[64ch] text-muted">
        &quot;Active&quot; means at least one user-signed action in the window, and a season is S1 onward. Challenges carry no time, so they count in
        the totals but not in the active or 2+ seasons numbers. A Daily Call is dated to its IST day. A big move is dated to when it was proposed,
        which is at most 2 hours before the owner approved it. Pausing a bot isn&apos;t counted. Every gap here makes a number lower, never higher.
      </p>
      </div>
    </section>
  );
}
