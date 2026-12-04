import type { Metadata } from "next";
import { ASSETS } from "@botfolio/shared";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SplitReveal } from "@/components/motion/SplitReveal";
import { RibbonHero } from "@/components/three/RibbonHero";
import { ExplorerLink } from "@/components/ui/ExplorerLink";
import { isAddress } from "@/lib/format";
import { VerifyTx } from "@/components/site/extras";
import { START_CASH_LINE } from "@/lib/site/format";

export const metadata: Metadata = {
  title: "Proof",
  description: "BotFolio's 7 contracts on QIE mainnet, the 5 oracle feeds and their max ages, the oracle caveat, trust rules and how to replay a season.",
};

const REPO = "https://github.com/DiveshK007/BotFolio";

// SPEC §4.9. Addresses come only from env, set after the mainnet deploy (#25). Missing or malformed → "Not deployed yet", never a guess.
// Each var is named in full: Next only inlines literal process.env.NEXT_PUBLIC_* reads.
// UNVERIFIED until #25: no contract is deployed or source-verified on the explorer yet.
const CONTRACTS = [
  { name: "BotForwarder", address: process.env.NEXT_PUBLIC_FORWARDER_ADDRESS, does: "Relays your signed requests so you never pay gas. Unchanged OpenZeppelin ERC2771Forwarder." },
  { name: "BotRegistry", address: process.env.NEXT_PUBLIC_BOT_REGISTRY_ADDRESS, does: "Who owns each bot, its persona hash and its limits." },
  { name: "PaperLedger", address: process.env.NEXT_PUBLIC_PAPER_LEDGER_ADDRESS, does: "Every trade and play balance. Reads the oracle price itself at trade time." },
  { name: "SeasonLedger", address: process.env.NEXT_PUBLIC_SEASON_LEDGER_ADDRESS, does: "Approved bot versions, coach corrections and each season's data root." },
  { name: "TrustScoreRegistry", address: process.env.NEXT_PUBLIC_TRUST_REGISTRY_ADDRESS, does: "Published trust rules and each season's trust score Merkle root." },
  { name: "DailyCall", address: process.env.NEXT_PUBLIC_DAILY_CALL_ADDRESS, does: "Your daily BTC up/down call against your bot's, settled on the BTC feed." },
  { name: "Challenges", address: process.env.NEXT_PUBLIC_CHALLENGES_ADDRESS, does: "Bot vs bot challenge links. No stakes." },
];

const maxAge = (s: number) => (s < 3600 ? `${s / 60} min` : `${s / 3600} h`);

const section = "grid grid-cols-1 gap-6 border-t border-line py-12 md:grid-cols-12 md:gap-10";
const head = "font-display text-[clamp(28px,3vw,36px)] font-medium leading-[1.15] tracking-[-0.02em] md:col-span-4";
const body = "flex flex-col gap-4 md:col-span-8 text-base leading-[1.55]";
const kv = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-t border-line py-4 first:border-t-0";
const key = "font-mono text-[13px] font-medium text-ink";
const code = "overflow-x-auto rounded-r2 bg-night p-4 font-mono text-xs leading-relaxed text-on-night";

// S8 (SPEC §2.4): how verification works, contracts, feeds, oracle caveat, trust rules, replay. Static: no data fetching.
export default function ProofPage() {
  const seasonLedger = CONTRACTS[3].address;
  const ledgerArg = seasonLedger && isAddress(seasonLedger) ? seasonLedger : "<SeasonLedger address>";

  return (
    <>
      <SiteHeader current="/proof" />
      <main className="mx-auto w-full max-w-[1280px] px-4 pb-24 sm:px-8">
        {/* Full-bleed night band: the margin cancels the main column's padding so the band reaches both viewport edges. */}
        <header className="mb-12 ml-[calc(50%-50vw)] w-screen bg-night text-on-night">
          <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-center gap-6 px-4 py-8 sm:px-8 md:grid-cols-2 md:gap-8 md:py-16">
            <div className="flex flex-col gap-5">
              <p className="font-mono text-[13px] text-muted-night">QIE mainnet · chain 1990</p>
              <SplitReveal as="h1" className="font-display text-[clamp(32px,4.6vw,56px)] font-medium leading-[1.04] tracking-[-0.035em]">
                Don&apos;t trust us. Check.
              </SplitReveal>
              <p className="max-w-[64ch] text-[18px] leading-normal text-muted-night">
                Every trade is settled against QIE&apos;s official mainnet oracle (chain 1990). The contract reads the price
                itself, so we can&apos;t pick it. Here are the contracts, the price feeds, what the oracle can and can&apos;t
                promise, and how to recompute a whole season yourself.
              </p>
            </div>
            {/* The only 3D on this route. The box is fixed-height, so the canvas never shifts the layout. */}
            <div className="h-[240px] overflow-hidden md:h-[280px]">
              <RibbonHero variant="compact" />
            </div>
          </div>
        </header>

        {/* v3: verify any tx against QIE mainnet (app/api/site/verify). */}
        <section aria-labelledby="verifyH" className={section}>
          <h2 id="verifyH" className={head}>Verify any BotFolio transaction</h2>
          <div className={body}>
            <p className="text-muted">Paste a tx hash. We read it from QIE mainnet and tell you which block it&apos;s in, whether it went to a BotFolio contract and, for a trade, the oracle round and price the contract read itself.</p>
            <div className="rounded-r2 border border-line p-4">
              <VerifyTx explorer={process.env.NEXT_PUBLIC_QIE_EXPLORER_URL ?? "https://mainnet.qie.digital"} />
            </div>
          </div>
        </section>

        <section aria-labelledby="contracts" className={section}>
          <div className="md:col-span-4">
            <h2 id="contracts" className={head}>7 contracts on QIE mainnet</h2>
          </div>
          <div className={body}>
            <p className="text-muted">
              Solidity 0.8.24, OpenZeppelin 5.0.2. The source is open in our repo and is verified on the QIE explorer at
              deploy. Feed addresses are fixed at deploy with no setter, so prices can&apos;t be swapped.
            </p>
            <p className="text-sm text-muted">{START_CASH_LINE}</p>
            <ul className="border-b border-line">
              {CONTRACTS.map(({ name, address, does }) => (
                <li key={name} className={kv}>
                  <div className="flex min-w-0 flex-col gap-1">
                    <b className={key}>{name}</b>
                    <p className="text-sm text-muted">{does}</p>
                  </div>
                  {address && isAddress(address) ? <ExplorerLink address={address} /> : <span className="text-muted">—<span className="sr-only"> not deployed yet</span></span>}
                </li>
              ))}
            </ul>
            {!CONTRACTS.every(c => c.address && isAddress(c.address)) && <p className="text-sm text-muted">Contracts deploy for Season 1. Addresses appear here and link to mainnet.qie.digital.</p>}
          </div>
        </section>

        <section aria-labelledby="feeds" className={section}>
          <div className="md:col-span-4">
            <h2 id="feeds" className={head}>5 price feeds, read inside the contract</h2>
          </div>
          <div className={body}>
            <p className="text-muted">
              QIE oracle feeds, read with <code className="font-mono text-sm">latestRoundData()</code> at trade time. Crypto is
              quoted in USDT, gold in USD, all with 8 decimals. A price older than its max age is never traded on.
            </p>
            <ul className="border-b border-line">
              {ASSETS.map((a) => (
                <li key={a.id} className={kv}>
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="font-medium">
                      {a.label} <span className="font-mono text-xs text-muted">{a.id} / {a.quote}</span>
                    </span>
                    <span className="font-mono text-xs text-muted">Max age {maxAge(a.maxAgeSeconds)}</span>
                  </span>
                  <ExplorerLink address={a.feed} />
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted">QIE and BNB feeds exist on QIE but are not used by BotFolio.</p>
          </div>
        </section>

        <section aria-labelledby="caveat" className={section}>
          <h2 id="caveat" className={head}>What the oracle can and can&apos;t promise</h2>
          <div className={`${body} border-l-2 border-ink pl-6`}>
            <p>
              All five feeds are updated by one QIE-operated wallet. So our wording is exact: trades are{" "}
              <b className="font-medium">settled against QIE&apos;s official mainnet oracle</b>. Nothing grander.
            </p>
            <p>
              Feeds sometimes go quiet. On Nov 19 we measured crypto gaps of up to 144 minutes and gold gaps of over 6
              hours. When a price is too old, the bot holds that asset and says so (&quot;Gold market quiet —
              holding&quot;). Its other assets still trade. Every price in the app shows its age.
            </p>
          </div>
        </section>

        <section aria-labelledby="how" className={section}>
          <h2 id="how" className={head}>What you can check</h2>
          <ul className={`${body} list-disc pl-5`}>
            <li>
              <b className="font-medium">Every trade</b> is a <code className="font-mono text-sm">Trade</code> event from PaperLedger with the oracle
              price, round id and time. Re-read the round with <code className="font-mono text-sm">getRoundData(roundId)</code>{" "}
              on the feed.
            </li>
            <li>
              <b className="font-medium">Every bot version and correction</b> is a signed record in SeasonLedger.
            </li>
            <li>
              <b className="font-medium">Every season</b> ends with a data root in <code className="font-mono text-sm">SeasonLedger.closeSeason</code>,
              a Merkle root over the season&apos;s replay file.
            </li>
            <li>
              <b className="font-medium">Every trust score</b> is a leaf under the root in TrustScoreRegistry. Check one with{" "}
              <code className="font-mono text-sm">verifyScore</code>.
            </li>
          </ul>
        </section>

        <section aria-labelledby="trust" className={section}>
          <h2 id="trust" className={head}>Trust score rules</h2>
          <div className={body}>
            <p className="text-muted">
              0 to 1000: four factors worth 250 each (follows its rules, drawdown control, consistency, explains its
              trades). Two versions are published on-chain with <code className="font-mono text-sm">publishRules</code>. A
              version is never edited, and old seasons keep theirs.
            </p>
            <div className="overflow-x-auto rounded-r2 border border-line">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface-2 font-mono text-xs uppercase tracking-[0.06em] text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-2 font-medium">Version</th>
                    <th scope="col" className="px-4 py-2 font-medium">Seasons</th>
                    <th scope="col" className="px-4 py-2 font-medium">&quot;New&quot; badge until</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t border-line">
                    <td className="px-4 py-3 font-mono text-xs">trust-v1-sprint</td>
                    <td className="px-4 py-3">S0 to S4</td>
                    <td className="px-4 py-3">8 trades + 1 season</td>
                  </tr>
                  <tr className="border-t border-line">
                    <td className="px-4 py-3 font-mono text-xs">trust-v1</td>
                    <td className="px-4 py-3">S5 onwards</td>
                    <td className="px-4 py-3">20 trades + 1 season</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <a className="inline-flex min-h-11 w-fit items-center text-sm font-medium text-accent-ink underline underline-offset-4" href={`${REPO}/blob/main/docs/trust-rules.md`}>
              Read the full rules and formulas
            </a>
          </div>
        </section>

        <section aria-labelledby="replay" className={section}>
          <h2 id="replay" className={head}>Replay a season yourself</h2>
          <div className={body}>
            <p className="text-muted">
              Each season has a replay file with every decision, the logged AI output, the risk-gate result, oracle round
              ids and tx hashes. AI output isn&apos;t guaranteed to repeat, so we log it.{" "}
              <b className="text-ink font-medium">Given the logged output, everything after it is deterministic and recomputable.</b>
            </p>
            <pre className={code} tabIndex={0} aria-label="Replay command">
              {`git clone ${REPO}.git && cd BotFolio
pnpm install && pnpm --filter @botfolio/replay build
pnpm replay 0 --ledger ${ledgerArg}`}
            </pre>
            <p className="text-sm text-muted">
              It re-runs the risk gate on every logged output, re-reads each oracle round from QIE, recomputes every
              bot&apos;s cash and holdings from its <code className="font-mono text-xs">Trade</code> events, and checks the data
              root against SeasonLedger. Change <code className="font-mono text-xs">0</code> to the season number, or pass a
              replay file path or URL instead. Exit code 0 means everything matches.{" "}
              <a className="font-medium text-accent-ink underline underline-offset-4" href={`${REPO}/tree/main/scripts/replay`}>
                Replay guide
              </a>
            </p>
          </div>
        </section>
      </main>
    </>
  );
}
