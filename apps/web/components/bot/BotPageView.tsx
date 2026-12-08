import type { ReactNode } from "react";
import { CountUp } from "@/components/motion/CountUp";
import { CARD, CHIP, GHOST, SECTION_TITLE } from "@/components/create/controls";
import { ClayPet } from "@/components/site/ClayPet";
import { FactorBar } from "./FactorBar";
import { ExplorerLink } from "@/components/ui/ExplorerLink";
import { Money } from "@/components/ui/Money";
import { OraclePrice } from "@/components/ui/OraclePrice";
import { ageAtCall, bpsPct, callBadge, checkText, formatUnits, inFlight, istTime, reasonTagText, staleNote, weightPct, type BotPage } from "@/lib/bot-record";
import { botSeed } from "@/lib/dna";
import { assetName, formatE8, isAddress, shortHex } from "@/lib/format";

const FACTORS = [
  ["fRules", "Follows its rules"],
  ["fDrawdown", "Drawdown control"],
  ["fConsistency", "Consistency"],
  ["fExplains", "Explains its trades"],
] as const;

const LABEL = "font-mono text-xs text-muted";

/** A season return as a count-up: the sign is text, the figure counts. */
function Pct({ bps, signed = true }: { bps: number; signed?: boolean }) {
  const sign = bps < 0 ? "−" : signed && bps > 0 ? "+" : "";
  return <CountUp to={Math.abs(bps) / 100} decimals={2} prefix={sign} suffix="%" />;
}

/**
 * S4 body (SPEC §2.4). Every string from the bot (name, persona, reasons, roasts) is untrusted (#159):
 * JSX text only, inside <bdi>, never a link, HTML or attribute that runs. The play-money line is in the root layout's footer.
 * Desktop: identity and holdings on the left, the record on the right. Mobile: one column in that same order.
 */
export function BotPageView({
  page,
  asOfMs,
  afterBot,
  callAction,
}: {
  page: BotPage;
  /** When the record was fetched: an unmined newest call older than the sending window didn't land (#378). */
  asOfMs?: number;
  /** /me: the owner's panel, right under the bot card. */
  afterBot?: ReactNode;
  /** /me: "Bad call" under each call. */
  callAction?: (decision: BotPage["decisions"][number]) => ReactNode;
}) {
  const { bot, mark, trust } = page;
  const start = BigInt(page.start_cash_e8);
  const latest = page.versions[0];
  const season = page.seasons[0];
  const price = (asset: string) => mark?.prices.find((p) => p.asset === asset);
  const checks = page.decisions.flatMap((d) => (d.checks ?? []).map((c) => ({ ...c, at: d.slot_time }))).slice(0, 5);

  // Holdings and trust sit under the bot card, or beside the calls on /me so the owner panel does not leave a dead right column.
  const ledger = (
    <>
        <section aria-labelledby="holdings" className={CARD}>
          <h2 id="holdings" className={SECTION_TITLE}>Holdings</h2>
          {mark ? (
            <ul className="flex flex-col divide-y divide-line">
              {mark.holdings.map((h) => {
                const p = price(h.asset);
                return (
                  <li key={h.asset} className="flex flex-col gap-1 py-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <b className="font-medium">
                        {assetName(h.asset)} <span className="font-mono text-xs font-normal text-muted">{formatUnits(h.units_e18)} units · {weightPct(h.value_e8, mark.value_e8)}%</span>
                      </b>
                      <Money valueE8={BigInt(h.value_e8)} startValueE8={start} />
                    </div>
                    {p ? (
                      <span className="text-sm">
                        <OraclePrice asset={h.asset} answerE8={BigInt(p.answer_e8)} roundId={p.round_id} updatedAt={Math.floor(Date.parse(p.updated_at) / 1000)} />
                      </span>
                    ) : (
                      <span className="text-xs text-muted">No oracle read at this mark</span>
                    )}
                  </li>
                );
              })}
              <li className="flex items-baseline justify-between gap-2 py-3">
                <b className="font-medium">
                  Cash <span className="font-mono text-xs font-normal text-muted">play USDT · {weightPct(mark.cash_e8, mark.value_e8)}%</span>
                </b>
                <Money valueE8={BigInt(mark.cash_e8)} startValueE8={start} />
              </li>
            </ul>
          ) : (
            <p className="text-muted">All cash until the first call.</p>
          )}
        </section>

        <section aria-labelledby="limits" className={CARD}>
          <h2 id="limits" className={SECTION_TITLE}>Limits</h2>
          {latest && (
            <p>
              Up to {latest.max_per_coin_bps / 100}% in one coin and {latest.max_trades_per_day} trades a day
              <span className="text-muted"> · v{latest.version}{bot.status !== "active" ? ` · ${bot.status}` : ""}</span>
            </p>
          )}
          {checks.length ? (
            <ul className="flex flex-col gap-1 text-sm">
              {checks.map((c, i) => (
                <li key={i}>
                  <span className="font-mono text-xs tabular-nums text-muted">{istTime(c.at)}</span> {checkText(c)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">The safety check hasn&apos;t had to clip or drop a trade yet.</p>
          )}
          <a href="/safety" className={`${GHOST} self-start`}>
            What the AI can&apos;t do
          </a>
        </section>

        <section aria-labelledby="trust" className={CARD}>
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="trust" className={SECTION_TITLE}>Trust score</h2>
            {trust && (
              <span className="font-display text-[28px] font-medium tracking-[-0.02em]">
                <CountUp to={trust.total} />
                <span className="text-sm font-normal text-muted"> / 1000</span>
              </span>
            )}
          </div>
          {trust ? (
            <>
              <ul className="mt-2 flex flex-col gap-3">
                {FACTORS.map(([key, label]) => (
                  <li key={key}>
                    <div className="flex justify-between text-sm">
                      <span>{label}</span>
                      <b className="font-mono font-normal tabular-nums">{trust[key]} / 250</b>
                    </div>
                    <FactorBar value={trust[key]} />
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted">
                Season {trust.season} · rules <span className="font-mono">{trust.rulesVersion}</span>
                {trust.provisional ? " · new bot, provisional" : ""}
              </p>
              <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
                {trust.scoresTx && trust.committedRoot === trust.root ? (
                  <>
                    Score root on QIE: <ExplorerLink tx={trust.scoresTx} />
                  </>
                ) : (
                  "Score root not on QIE yet."
                )}
              </p>
            </>
          ) : (
            <p className="text-muted">Scored at the first season close.</p>
          )}
        </section>
    </>
  );

  return (
    <div className="grid gap-6 min-[980px]:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] min-[980px]:items-start min-[980px]:gap-x-10">
      <div className="flex flex-col gap-6">
        <section aria-label="Bot" className={CARD}>
          <div className="flex items-center gap-4">
            <span aria-hidden="true" className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-r2 border border-line bg-surface-2">
              <ClayPet size={56} idle seed={bot.dna_seed || botSeed(bot.id)} hint={`${bot.name} ${bot.persona}`} version={latest?.version ?? 1} />
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em] [overflow-wrap:anywhere]">
                <bdi>{bot.name}</bdi>
              </h1>
              <p className="font-mono text-xs text-muted">
                bot #{bot.id}
                {latest ? ` · v${latest.version}` : ""}
                {bot.status !== "active" ? ` · ${bot.status}` : ""}
              </p>
            </div>
          </div>
          {bot.is_house && <p className={`${CHIP} self-start`}>House bot · listed, never ranked</p>}
          {bot.persona && (
            <p className="[overflow-wrap:anywhere]">
              <bdi>{bot.persona}</bdi>
            </p>
          )}
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
            Owner {bot.owner_qie_name ? <bdi className="font-mono text-ink">{bot.owner_qie_name}</bdi> : null}
            <ExplorerLink address={bot.owner_wallet} />
            {isAddress(bot.owner_wallet) && (
              <a href={`/player/${bot.owner_wallet.toLowerCase()}`} className="underline underline-offset-2">
                Player page
              </a>
            )}
          </p>
          <div className="mt-1 border-t border-line pt-4">
            <p className={LABEL}>Play value</p>
            {mark ? (
              <>
                <p className="mt-1 font-display text-[40px] font-medium leading-[1.05] tracking-[-0.03em]">
                  <Money valueE8={BigInt(mark.value_e8)} startValueE8={start} />
                </p>
                <p className="text-sm text-muted">
                  <Money valueE8={BigInt(mark.value_e8)} startValueE8={start} delta /> since start · marked at the {istTime(mark.slot_time)} call
                </p>
              </>
            ) : (
              <p className="mt-1 text-muted">No mark yet: the first mark comes with its first trade on QIE.</p>
            )}
            {season && (
              <p className="mt-2 text-sm">
                Season {season.season}:{" "}
                <b className={`font-medium tabular-nums ${season.return_bps < 0 ? "text-down" : "text-up"}`}>
                  <Pct bps={season.return_bps} />
                </b>
                <span className="text-muted"> · max drop {bpsPct(season.max_dd_bps, false)}</span>
                {season.battle_rank !== null && !bot.is_house ? <span className="text-muted"> · rank #{season.battle_rank}</span> : null}
              </p>
            )}
          </div>
        </section>

        {afterBot}

        {afterBot === undefined ? ledger : null}
      </div>

      <div className="flex flex-col gap-6">
        {afterBot === undefined ? null : ledger}
        <section aria-labelledby="calls" className={CARD}>
          <h2 id="calls" className={SECTION_TITLE}>Every call, with its reason</h2>
          {page.decisions.length ? (
            <ol className="flex flex-col divide-y divide-line">
              {page.decisions.map((d) => {
                const label = callBadge(d, inFlight(d, d.slot_time === page.decisions[0]!.slot_time, asOfMs ?? Date.parse(d.slot_time)));
                const tag = reasonTagText(d.reason_tag);
                const stale = staleNote(d);
                return (
                  <li key={d.id} className="flex flex-col gap-2 py-4">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                      <span className="tabular-nums text-muted">{istTime(d.slot_time)}</span>
                      <span className={`${CHIP} ${d.status === "executed" && d.traded !== false ? "border-ink text-ink" : "text-muted"}`}>{label}</span>
                      <span className="text-muted">v{d.version}</span>
                      {tag && <span className="text-muted">{tag}</span>}
                    </div>
                    {stale && <p className="text-sm text-muted">{stale}</p>}
                    {/* Never a blank slot (SPEC §2.2): a call with no logged reason still says what happened. */}
                    <p className="[overflow-wrap:anywhere]">
                      {d.reason ? <bdi>{d.reason}</bdi> : <span className="text-muted">{label}. No reason was logged for this call.</span>}
                    </p>
                    {d.roast && (
                      <p className="text-sm text-muted [overflow-wrap:anywhere]">
                        <bdi>{d.roast}</bdi>
                      </p>
                    )}
                    {callAction?.(d)}
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="text-muted">No calls yet. Bots decide at 09:00, 13:00, 17:00 and 21:00 IST.</p>
          )}
          {page.decisions.length >= 50 && <p className="text-xs text-muted">The latest 50 calls. Every earlier one is in the season&apos;s replay file.</p>}
        </section>

        <section aria-labelledby="trades" className={CARD}>
          <h2 id="trades" className={SECTION_TITLE}>Trades on QIE</h2>
          <p className="text-xs text-muted">Sent by BotFolio&apos;s runner and priced inside PaperLedger by QIE&apos;s official mainnet oracle. Owner-signed marks an Approve Big Move.</p>
          {page.trades.length ? (
            <ol className="flex flex-col divide-y divide-line">
              {page.trades.map((t, i) => {
                const age = ageAtCall(t);
                return (
                  <li key={`${t.tx_hash}:${i}`} className="flex flex-col gap-1 py-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <b className="font-medium">
                        {t.side === "BUY" ? "Bought" : "Sold"} {assetName(t.asset)}{" "}
                        <span className="font-normal">
                          <Money valueE8={BigInt(t.cash_e8)} startValueE8={start} />
                        </span>
                      </b>
                      <span className="font-mono text-xs text-muted">{istTime(t.slot_time)} call</span>
                    </div>
                    <p className="text-sm">
                      ${formatE8(BigInt(t.price_e8), t.asset === "XRP" ? 4 : 2)} <span className="text-muted">· QIE oracle round {t.round_id}</span>
                      {age ? <span className="text-xs text-muted"> · {age}</span> : null}
                    </p>
                    {t.reason && (
                      <p className="text-sm text-muted [overflow-wrap:anywhere]">
                        <bdi>{t.reason}</bdi>
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <ExplorerLink tx={t.tx_hash} />
                      {t.owner_signed && <span className={CHIP}>Owner-signed</span>}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="text-muted">No trades on chain yet.</p>
          )}
        </section>

        <section aria-labelledby="versions" className={CARD}>
          <h2 id="versions" className={SECTION_TITLE}>Versions</h2>
          <ol className="flex flex-col divide-y divide-line">
            {page.versions.map((v) => (
              <li key={v.version} className="flex flex-col gap-1 py-4">
                <b className="font-medium">
                  v{v.version} <span className="font-normal text-muted">· {v.source === "create" ? "created" : "approved after coaching"}{v.approved_at ? ` ${istTime(v.approved_at)}` : ""}</span>
                </b>
                <p className="text-sm text-muted">
                  Max {bpsPct(v.max_per_coin_bps, false)} per coin · {v.max_trades_per_day} trades a day
                </p>
                <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  Config hash <span className="break-all font-mono text-ink" title={v.config_hash}>{shortHex(v.config_hash)}</span>
                  {v.committed_tx && <ExplorerLink tx={v.committed_tx} />}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="replay" className={CARD}>
          <h2 id="replay" className={SECTION_TITLE}>Check it yourself</h2>
          <p className="text-sm text-muted">
            Each season&apos;s replay file recomputes every call, the risk gate and every trade, and checks them against QIE&apos;s official mainnet oracle.
          </p>
          <a href="/proof#replay" className={`${GHOST} self-start`}>
            Replay this season
          </a>
        </section>
      </div>
    </div>
  );
}
