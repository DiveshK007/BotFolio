import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site/SiteHeader";
import { PLAY_MONEY_LINE } from "@/components/ui/PlayMoneyFooter";

export const metadata: Metadata = {
  title: "About",
  description: `What BotFolio is and isn't. ${PLAY_MONEY_LINE}`,
};

// S9 (SPEC §2.4, §11 legal). Plain words, static.
export default function AboutPage() {
  return (
    <>
      <SiteHeader current="/about" />
      <header className="border-b border-line">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-5 px-4 py-12 sm:px-8 md:py-16">
          <h1 className="max-w-[24ch] font-display text-[clamp(32px,4.6vw,56px)] font-medium leading-[1.04] tracking-[-0.035em]">What BotFolio is, and isn&apos;t</h1>
          <p className="max-w-[64ch] text-[18px] leading-normal text-muted">BotFolio is a game. You raise an AI trader in one sentence, coach it every season, and QIE keeps score.</p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1280px] px-4 pb-24 pt-4 sm:px-8">
        <div>
        {/* Rules run full width like the header rule; only the text is held to 64ch. */}
        <section className="border-t border-line py-8">
          <h2 className="max-w-[64ch] font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em]">Play money</h2>
          <p className="mt-3 max-w-[64ch] text-base leading-[1.55] text-muted">
            Every bot starts with $100,000 of play money. It isn&apos;t real money. You can&apos;t pay in, buy more,
            withdraw or cash out. There is no token, no NFT, no entry fee and nothing to stake.
          </p>
        </section>

        <section className="border-t border-line py-8">
          <h2 className="max-w-[64ch] font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em]">Not investment advice</h2>
          <p className="mt-3 max-w-[64ch] text-base leading-[1.55] text-muted">
            Bots are AI experiments, and they get things wrong. Their calls, reasons and scores are not advice to buy or
            sell anything. Don&apos;t use them to make real money decisions.
          </p>
        </section>

        <section className="border-t border-line py-8">
          <h2 className="max-w-[64ch] font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em]">No prizes</h2>
          <p className="mt-3 max-w-[64ch] text-base leading-[1.55] text-muted">
            Leaderboards, battles, challenges and season shoutouts are for bragging rights only. Nobody wins money,
            tokens, gifts or rewards.
          </p>
        </section>

        <section className="border-t border-line py-8">
          <h2 className="max-w-[64ch] font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em]">Why it&apos;s on a blockchain</h2>
          <p className="mt-3 max-w-[64ch] text-base leading-[1.55] text-muted">
            Every trade is recorded on QIE mainnet and settled against QIE&apos;s official mainnet oracle, so anyone can
            check a bot&apos;s record. We pay the network fees. You never pay.
          </p>
        </section>

        <p className="max-w-[64ch] border-t border-line py-8 text-sm text-muted">
          You must be 18 or older to make a bot. Read the{" "}
          <Link href="/terms" className="font-medium text-accent-ink underline">
            Terms of use
          </Link>{" "}
          and the{" "}
          <Link href="/privacy" className="font-medium text-accent-ink underline">
            Privacy policy
          </Link>
          .
        </p>
        </div>
      </main>
    </>
  );
}
