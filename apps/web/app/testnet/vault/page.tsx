import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { CARD, CHIP, SECTION_TITLE } from "@/components/create/controls";
import { formatUnits } from "@/lib/bot-record";
import { shortHex } from "@/lib/format";
import { cappedVaultAddress, vaultRecord } from "@/lib/capped";

// Linked from no page, and kept out of search (#423 A6).
export const metadata: Metadata = { title: "Testnet vault prototype", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const EXPLORER = "https://testnet.qie.digital"; // UNVERIFIED: QIE testnet explorer host

// A6–A7 (#423): the CappedVault prototype on QIE testnet. 404 unless NEXT_PUBLIC_CAPPED_VAULT_ADDRESS is set.
export default async function TestnetVaultPage() {
  const vault = cappedVaultAddress();
  if (!vault) notFound();
  const record = await vaultRecord(vault);

  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-[880px] flex-col gap-6 px-(--pad) pb-16 pt-6">
        <section aria-labelledby="vault" className={CARD}>
          <p className={`${CHIP} self-start`}>QIE testnet only · test tokens with no value</p>
          <h1 id="vault" className="t-h2">Capped vault prototype</h1>
          <p>
            A study for QIE&apos;s question about real trading. An owner deposits test tokens, grants their bot per-trade and per-day
            caps, and can revoke or withdraw at any time. The bot&apos;s orders are signed by a testnet runner key; the vault checks the caps
            before any swap. BotFolio itself stays play money: this vault refuses to deploy on QIE mainnet.
          </p>
          <p className="flex flex-wrap gap-2 text-sm text-muted">
            Vault <span className="font-mono">{shortHex(vault)}</span>
            {record && (
              <>
                · per account up to {formatUnits(record.accountCap.toString())} · all accounts up to {formatUnits(record.globalCap.toString())}
                {record.paused ? " · paused" : ""}
              </>
            )}
          </p>
        </section>
        <section aria-labelledby="events" className={CARD}>
          <h2 id="events" className={SECTION_TITLE}>Recent vault events</h2>
          {!record ? (
            <p className="text-muted">QIE testnet didn&apos;t answer. Try again in a minute.</p>
          ) : record.events.length === 0 ? (
            <p className="text-muted">No deposits, swaps or withdrawals in the last 50,000 blocks.</p>
          ) : (
            <ol className="flex flex-col divide-y divide-line text-sm">
              {record.events.map((e) => (
                <li key={`${e.tx}-${e.kind}-${e.amounts.join("-")}`} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                  <span>
                    <b className="font-medium">{e.kind}</b> <span className="font-mono text-xs text-muted">{shortHex(e.account)}</span>{" "}
                    {e.amounts.map((a) => formatUnits(a.toString())).join(" → ")}
                  </span>
                  <a href={`${EXPLORER}/tx/${e.tx}`} className="font-mono text-xs text-accent-ink underline" rel="noreferrer">
                    block {e.block.toString()}
                  </a>
                </li>
              ))}
            </ol>
          )}
        </section>
      </main>
    </>
  );
}
