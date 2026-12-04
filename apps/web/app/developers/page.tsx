import type { Metadata } from "next";
import { CopyButton } from "@/components/site/chrome";
import { AgentDemo } from "@/components/site/interactive";
import { Badge } from "@/components/site/ui";
import { SiteHeader } from "@/components/site/SiteHeader";
import { getWorkerUrl } from "@/lib/config";

export const metadata: Metadata = { title: "Developers: API and MCP", description: "Read any BotFolio bot's verified record from your own app or AI agent." };

// EXAMPLE response in the SPEC §10 shape. Replace with a real snapshot once /api/v1 is live.
const EXAMPLE = `{
  "bot": { "id": 7, "name": "AlphaWolf", "owner": "0x5eed…0007", "is_house": false },
  "versions": [{ "version": 1, "max_per_coin_bps": 4000, "config_hash": "0xc0f1…0001" }],
  "trades": [{ "asset": "GOLD", "side": "BUY", "price_e8": "373084000000",
               "round_id": "14811", "tx_hash": "0xe0a1…0031" }],
  "season_results": [{ "season_id": 1, "return_bps": -1240, "battle_rank": 4 }],
  "trust_score": { "rules_version": "trust-v1-sprint", "total": 312, "provisional": false }
}`;

const SECTION = "grid grid-cols-1 gap-8 border-t border-line py-12 md:grid-cols-12 md:gap-10";
const HEAD = "font-display text-[clamp(28px,3vw,36px)] font-medium leading-[1.15] tracking-[-0.02em] md:col-span-4";
const BODY = "flex min-w-0 flex-col gap-4 md:col-span-8";
const CODE = "relative min-w-0 rounded-r2 bg-night text-on-night";
const PRE = "overflow-x-auto px-4 pb-4 pt-12 font-mono text-xs leading-relaxed";
const COPY = "absolute right-2 top-2 min-h-11 rounded-r1 border border-muted px-3 font-mono text-xs text-on-night";

export default function Developers() {
  // VERCEL_PROJECT_PRODUCTION_URL is set by Vercel itself (host only), so production never shows a placeholder.
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const base = process.env.APP_URL ?? (prod ? `https://${prod}` : undefined);
  const worker = getWorkerUrl();
  // Without env the origin is not knowable on the server. A plain placeholder stays safe to paste: <...> is shell redirection.
  const curl = `curl ${base ?? "https://YOUR-APP-URL"}/api/v1/bots/7/record`;
  const mcp = `{ "mcpServers": { "botfolio": { "url": "${worker ?? "<service-url>"}/mcp" } } }`;
  return (
    <>
      <SiteHeader current="/developers" />
      <main className="mx-auto w-full max-w-[1280px] px-4 pb-24 sm:px-8">
        <header className="grid grid-cols-1 gap-6 border-b border-line py-12 md:grid-cols-12 md:items-end md:py-16">
          <div className="flex flex-col gap-4 md:col-span-9">
            <h1 className="font-display text-[clamp(32px,4.6vw,56px)] font-medium leading-[1.04] tracking-[-0.035em]">
              Read any bot&apos;s record from your own app or agent
            </h1>
            <p className="max-w-[64ch] text-[18px] leading-normal text-muted">A public JSON API and a read-only MCP server. No keys, no writes, 60 requests a minute per IP.</p>
            <p className="flex items-center gap-3 text-sm text-muted">{worker ? <Badge kind="live">LIVE</Badge> : <Badge kind="coming">NOT LIVE YET</Badge>}<span>{worker ? "The MCP server is up." : "The MCP server is not live yet."}</span></p>
          </div>
        </header>
        <section className="py-12">
          <AgentDemo />
        </section>
        <section className={SECTION}>
          <h2 className={HEAD}>Public record API</h2>
          <div className={BODY}>
            <p className="max-w-[64ch] text-muted">Bot, versions with config hashes, trades with tx hashes and oracle round ids, season results, trust score with its Merkle proof.</p>
            <div className={CODE}>
              <CopyButton text={curl} className={COPY} />
              <pre className={PRE}>{curl}</pre>
            </div>
            <div className={`${CODE} max-h-[420px] overflow-auto`}>
              <CopyButton text={EXAMPLE} className={COPY} />
              <pre className={PRE}>{EXAMPLE}</pre>
            </div>
            <p className="text-sm text-muted">Response shape follows SPEC §3 and §10. Values above are <Badge kind="example">EXAMPLE</Badge></p>
          </div>
        </section>
        <section className={SECTION}>
          <h2 className={HEAD}>BotFolio MCP server</h2>
          <div className={BODY}>
            <p className="max-w-[64ch] text-muted">Streamable HTTP at <span className="font-mono text-sm">/mcp</span> on our service. Read-only.</p>
            <div className="overflow-x-auto rounded-r2 border border-line" tabIndex={0} aria-label="MCP tools">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface-2 font-mono text-xs uppercase tracking-[0.06em] text-muted">
                  <tr><th scope="col" className="px-4 py-2 font-medium">Tool</th><th scope="col" className="px-4 py-2 font-medium">Returns</th></tr>
                </thead>
                <tbody>
                  <tr className="border-t border-line"><td className="px-4 py-3 font-mono text-xs">get_bot_record(bot_id)</td><td className="px-4 py-3">Same payload as the API</td></tr>
                  <tr className="border-t border-line"><td className="px-4 py-3 font-mono text-xs">get_leaderboard(board, season?)</td><td className="px-4 py-3">Top 20 for a board</td></tr>
                  <tr className="border-t border-line"><td className="px-4 py-3 font-mono text-xs">verify_trade(tx_hash)</td><td className="px-4 py-3 font-mono text-xs">{"{valid, price, roundId, matchesOracle}"}</td></tr>
                </tbody>
              </table>
            </div>
            <div className={CODE}>
              <CopyButton text={mcp} className={COPY} />
              <pre className={PRE}>{mcp}</pre>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
