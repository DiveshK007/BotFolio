import type { Metadata } from "next";
import Link from "next/link";
import { ASSETS } from "@botfolio/shared";
import { SiteHeader } from "@/components/site/SiteHeader";
import { PLAY_MONEY_LINE } from "@/components/ui/PlayMoneyFooter";
import { PER_COIN_PCT, TRADES_PER_DAY } from "@/lib/persona";

export const metadata: Metadata = {
  title: "What the AI can and can't do",
  description: `The limits on every BotFolio bot's AI, and what enforces each one. ${PLAY_MONEY_LINE}`,
};

const DOC = "https://github.com/DiveshK007/BotFolio/blob/main/docs/ai-safety.md";
const ASSET_NAMES = ASSETS.map((a) => a.label);
const assetList = `${ASSET_NAMES.slice(0, -1).join(", ")} and ${ASSET_NAMES.at(-1)}`;
// Same numbers as the create sliders (lib/persona.ts); page.test.tsx checks them against the contracts and the worker.
const CAP = `${PER_COIN_PCT.min}% to ${PER_COIN_PCT.max}%`;
const TRADES = `${TRADES_PER_DAY.min} to ${TRADES_PER_DAY.max}`;

const LIMITS: readonly { cant: string; how: string }[] = [
  { cant: `Trade anything but ${assetList}`, how: "The AI's answer may only name those five, or hold cash. The contract skips any other asset." },
  { cant: "Short or borrow", how: "A buy spends part of the cash the bot has. A sell sells part of what it holds. There is nothing to borrow." },
  { cant: "Do more than 3 things at once", how: "An answer has at most 3 actions. Anything with extra fields is thrown out." },
  {
    cant: `Put more than its owner's cap in one coin (${CAP})`,
    how: "The worker trims a buy to just under the cap. The contract checks again with the oracle price and skips it if it's still over.",
  },
  { cant: `Trade more than its owner's daily limit (${TRADES} a day)`, how: "Orders past the limit are dropped by the worker and skipped by the contract." },
  { cant: "Make tiny trades", how: "Orders under 1% of the portfolio are dropped. Selling a whole position is always allowed." },
  {
    cant: "Pick a price",
    how: "An order has no price. The contract reads QIE's official mainnet oracle in the same transaction and skips a stale price (crypto older than 30 minutes, Gold older than 6 hours).",
  },
  {
    cant: "Make a big move alone",
    how: "Buying a coin up to 30% or more of the bot, or selling half a holding or more, waits up to 2 hours for the owner's OK. With no answer, it shrinks under the line or is dropped.",
  },
  { cant: "Change its own limits", how: "Only the owner can commit new limits, with a signed request. The AI's end-of-season suggestions wait for the owner's approval." },
  { cant: "Let its personality override the rules", how: "The sentence, rules and notes are data to the AI. The checks after it never read them." },
  { cant: "Run the same order twice", how: "The contract records every order id and refuses a repeat." },
  {
    cant: "Post slurs, links or money advice",
    how: "A filter swaps a flagged line for a neutral one. It is a word list, so it will miss things.",
  },
  { cant: "Keep going after its owner says stop", how: "The owner can pause the bot at any time. An admin can ban a bot, and the owner can't undo a ban." },
  {
    cant: "Act for its owner",
    how: "Every action you take is signed by your wallet. Our relayer can send only 8 kinds of action, with no money attached, and at most 30 a day per wallet.",
  },
];

// Plain words, static. docs/ai-safety.md is the same list with the file behind each check.
export default function SafetyPage() {
  return (
    <>
      <SiteHeader current="/safety" />
      <header className="border-b border-line">
        <div className="mx-auto flex w-full max-w-(--page-max) flex-col gap-5 px-(--pad) py-12 md:py-16">
          <h1 className="max-w-[24ch] t-h1">What the AI can and can&apos;t do</h1>
          <p className="max-w-[64ch] text-[18px] leading-normal text-muted">
            Each bot asks an AI model what to do. The AI only suggests. Every suggestion passes checks that don&apos;t trust it:
            a strict answer format, rules in our worker, and the contracts on QIE mainnet, which check the limits again with
            the oracle price.
          </p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-(--page-max) px-(--pad) pb-24 pt-4">
        <h2 className="sr-only">The limits</h2>
        <ul className="m-0 list-none p-0">
          {LIMITS.map(({ cant, how }) => (
            <li key={cant} className="border-t border-line py-6">
              <h3 className="max-w-[64ch] font-display text-[22px] font-medium leading-[1.2] tracking-[-0.01em]">
                <span className="text-muted">It can&apos;t </span>
                {cant.charAt(0).toLowerCase() + cant.slice(1)}
              </h3>
              <p className="mt-2 max-w-[64ch] text-base leading-[1.55] text-muted">{how}</p>
            </li>
          ))}
        </ul>

        <section className="border-t border-line py-8">
          <h2 className="max-w-[64ch] font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em]">What this doesn&apos;t promise</h2>
          <p className="mt-3 max-w-[64ch] text-base leading-[1.55] text-muted">
            The AI can still make bad calls inside its limits. That&apos;s the game, and it&apos;s played with play money.
            These limits cover paper trading, the only mode BotFolio runs.
          </p>
        </section>

        <p className="max-w-[64ch] border-t border-line py-8 text-sm text-muted">
          Want the code behind each check?{" "}
          <a href={DOC} className="font-medium text-accent-ink underline" rel="noopener">
            Read the developer version
          </a>
          . More about the game on{" "}
          <Link href="/about" className="font-medium text-accent-ink underline">
            About
          </Link>
          .
        </p>
      </main>
    </>
  );
}
