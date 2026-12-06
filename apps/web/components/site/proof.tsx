/** Server components for proof data. Each one renders its own loading/empty/error state. Every root carries .bf so it styles on any page. */
import { ASSETS, explorerAddress, type AssetId } from "@botfolio/shared";
import { ClayPet as BotHead } from "./ClayPet";
import { Badge, ErrorFallback, StatusBadge, TxChip } from "./ui";
import { assetLabel, e8ToNumber, money, istTime, priceDecimals, short, usd } from "@/lib/site/format";
import { SAMPLE_BOTS } from "@/lib/site/sample";
import type { ActivityStats, ContractInfo, Loaded, Trade } from "@/lib/site/types";

export function ContractsTable({ contracts }: { contracts: ContractInfo[] }) {
  return (
    <div className="bf">
      <div className="scroll" tabIndex={0} aria-label="Contracts"><table>
        <thead><tr><th>Contract</th><th>What it does</th><th>Address</th><th>Status</th></tr></thead>
        <tbody>{contracts.map(c => (
          <tr key={c.name}><td><b className="mono">{c.name}</b></td><td>{c.what}</td>
            <td>{c.address ? <a className="tx" href={explorerAddress(c.address)} target="_blank" rel="noopener">{short(c.address)}</a> : <span className="text-muted">—<span className="sr-only"> not deployed yet</span></span>}</td>
            <td>{c.address ? <Badge kind="verified">VERIFIED</Badge> : <Badge kind="coming">FOR SEASON 1</Badge>}</td></tr>
        ))}</tbody></table></div>
      <p className="small muted" style={{ marginTop: 12 }}>Contracts deploy for Season 1. Addresses appear here and link to mainnet.qie.digital.</p>
    </div>
  );
}

export function FeedsTable() {
  return (
    <div className="bf">
      <div className="scroll" tabIndex={0} aria-label="Oracle feeds"><table>
        <thead><tr><th>Asset</th><th>Quote</th><th>Feed address</th><th>Max age</th><th>Status</th></tr></thead>
        <tbody>{ASSETS.map(a => (
          <tr key={a.id}><td><b>{a.label}</b></td><td className="mono">{a.id} / {a.quote}</td><td><a className="tx" href={explorerAddress(a.feed)} target="_blank" rel="noopener">{short(a.feed)}</a></td><td className="nowrap">{a.maxAgeSeconds >= 3600 ? `${a.maxAgeSeconds / 3600} h` : `${a.maxAgeSeconds / 60} min`}</td><td><Badge kind="verified">ON</Badge></td></tr>
        ))}</tbody></table></div>
    </div>
  );
}

export function LatestTrades({ trades }: { trades: Loaded<Trade[]> }) {
  if (trades.status === "error") return <ErrorFallback what="Latest trades" source={trades.source} />;
  if (trades.status === "notlive" || !trades.data)
    return <div className="bf"><div className="tile"><div className="k">Latest trades</div><p style={{ marginTop: 8 }}><b>Nothing yet, and that&apos;s honest.</b> Contracts deploy for Season 1; the first trade shows up here when the first bot is born.</p></div></div>;
  if (trades.data.length === 0) return <div className="bf"><div className="tile"><div className="k">Latest trades</div><p style={{ marginTop: 8 }}>No trades in the last slot. Bots held, probably sulking.</p></div></div>;
  return (
    <div className="bf">
      <div className="block-head"><div className="row"><h3>Latest trades</h3><StatusBadge status={trades.status} /></div>{trades.updatedAt && <span className="small muted">Updated {istTime(trades.updatedAt)}{trades.status === "example" ? " (example)" : ""}</span>}</div>
      <div className="card"><ul className="feed">{trades.data.map(t => {
        const b = t.bot ?? (trades.status === "example" ? SAMPLE_BOTS[t.botId] : undefined) ?? { id: t.botId, name: `Bot #${t.botId}`, emoji: "", isHouse: false, ownerWallet: "0x" as `0x${string}`, color: undefined };
        return <li key={t.txHash}><span className="block size-10 shrink-0"><BotHead size={40} bot={b} /></span><div><div className="what">{b.name}{b.isHouse && <> <Badge kind="house">HOUSE</Badge></>} {t.side === "BUY" ? "bought" : "sold"} {money(t.inrDisplay)} of {assetLabel(t.asset as AssetId)}</div>
          <div className="meta"><span className="nowrap">{istTime(t.blockTime)}</span><span className="mono nowrap">{usd(e8ToNumber(t.priceE8), priceDecimals(t.asset))}</span><span className="mono nowrap">round {t.roundId}</span>{t.age && <span className="nowrap">{t.age}</span>}<span className="nowrap">{t.userSigned ? <b>signed by owner</b> : "sent by runner"}</span></div></div><TxChip hash={t.txHash} /></li>;
      })}</ul></div>
    </div>
  );
}

const USER_TILES: [keyof ActivityStats, string, string][] = [["uniqueSigners", "Unique signers", "wallets that signed anything"], ["userSignedTxs", "User-signed txs", "all user actions below"], ["botsCreated", "Bots created", "createBot"], ["corrections", "Coaching corrections", "recordCorrection"], ["v2Approvals", "v2 approvals", "commitVersion"], ["approvedBigMoves", "Approved big moves", "executeApproved"], ["dailyCalls", "Daily calls", "DailyCall.call"], ["challenges", "Challenges", "create + accept"]];
export function ActivityPanel({ stats }: { stats: Loaded<ActivityStats> }) {
  if (stats.status === "error") return <ErrorFallback what="Activity numbers" source={stats.source} />;
  const d = stats.data;
  const v = (n?: number) => (d && n !== undefined ? n.toLocaleString("en-US") : "—");
  // One hairline table per group: labels in sentence case, the function that emits each count as nowrap mono.
  const row = (label: string, sub: string, value: string) => (
    <div key={label} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 border-b border-line py-3">
      <dt className="min-w-0 text-sm">{label}<span className="block whitespace-nowrap font-mono text-xs text-muted">{sub}</span></dt>
      <dd className="m-0 font-mono text-[15px] tabular-nums">{value}</dd>
    </div>
  );
  return (
    <div className="bf">
      <div className="block-head"><div className="row"><h3>User-signed</h3>{d ? <StatusBadge status={stats.status} /> : <Badge kind="coming">COUNTING STARTS AT DEPLOY</Badge>}</div>{stats.updatedAt && d && <span className="small muted">Updated {istTime(stats.updatedAt)}</span>}</div>
      <dl className="m-0 border-t border-line">{USER_TILES.map(([k, label, sub]) => row(label, sub, v(d?.[k] as number | undefined)))}</dl>
      <div className="block-head" style={{ marginTop: 32 }}><div className="row"><h3>System</h3><span className="small muted">never added to the numbers above</span></div></div>
      <dl className="m-0 border-t border-line">
        {row("Runner batches", "executeBatch", v(d?.system.runnerBatches))}
        {row("Daily call settlements", "DailyCall.settle", v(d?.system.dailyCallSettlements))}
        {row("Season roots", "closeSeason + commitScores", v(d?.system.seasonRoots))}
      </dl>
      {!d && <p className="small muted" style={{ marginTop: 12 }}>These fill in from indexed chain events once the contracts and worker are live.</p>}
    </div>
  );
}
