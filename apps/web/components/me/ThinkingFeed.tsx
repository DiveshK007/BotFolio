"use client";

import { ASSETS, type AssetId } from "@botfolio/shared";
import { motion, type Variants } from "framer-motion";
import { useEffect, useState } from "react";
import { parseAbi } from "viem";
import { CARD, SECTION_TITLE } from "@/components/create/controls";
import { DUR, EASE_OUT } from "@/components/motion/tokens";
import { useMotionOK } from "@/components/motion/useMotionOK";
import { OraclePrice } from "@/components/ui/OraclePrice";
import { callLabel, type BotPage } from "@/lib/bot-record";
import { countdown, nextSlot } from "@/lib/owner";
import { createChainClient } from "@/lib/relay-call";

const FEED_ABI = parseAbi(["function latestRoundData() view returns (uint80, int256, uint256, uint256, uint80)"]);

/** The asset the bot is most exposed to, else BTC (the Daily Call asset). */
export function watching(page: Pick<BotPage, "mark">): AssetId {
  const top = [...(page.mark?.holdings ?? [])].sort((a, b) => (BigInt(b.value_e8) > BigInt(a.value_e8) ? 1 : -1))[0];
  return top?.asset ?? "BTC";
}

type Live = { answerE8: bigint; roundId: bigint; updatedAt: number } | null;

// The lines of a new thought enter one after another; reduced motion shows them all at once.
const listMotion = (ok: boolean): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: ok ? 0.06 : 0 } },
});
const line = (ok: boolean): Variants => ({
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: ok ? DUR.base : 0, ease: EASE_OUT } },
});

/**
 * #77 thinking feed (SPEC §2.2): between slots, the latest one-liner and a countdown to the next call. No extra LLM
 * call: the last decision's text plus one live read of the watched feed on QIE.
 */
export function ThinkingFeed({ page, now }: { page: BotPage; now: number }) {
  const asset = watching(page);
  const ok = useMotionOK();
  const [live, setLive] = useState<Live | "failed">(null);
  useEffect(() => {
    let on = true;
    const feed = ASSETS.find((a) => a.id === asset)!.feed;
    createChainClient()
      .readContract({ address: feed, abi: FEED_ABI, functionName: "latestRoundData" })
      .then(([roundId, answer, , updatedAt]) => on && setLive({ answerE8: answer, roundId, updatedAt: Number(updatedAt) }))
      .catch(() => on && setLive("failed"));
    return () => {
      on = false;
    };
  }, [asset]);

  const last = page.decisions[0];
  const paused = page.bot.status !== "active";
  return (
    <section aria-labelledby="thinking" className={CARD}>
      <h2 id="thinking" className={SECTION_TITLE}>
        What <bdi>{page.bot.name}</bdi> is thinking
      </h2>
      {/* Keyed on the newest call, so a new one replays the entrance. */}
      <motion.div key={last?.id ?? "none"} variants={listMotion(ok)} initial={ok ? "hidden" : false} animate="show" className="flex flex-col gap-2">
        {last ? (
          <>
            <motion.p variants={line(ok)} className="[overflow-wrap:anywhere]">
              {last.reason ? <bdi>{last.reason}</bdi> : <span className="text-muted">{callLabel(last.status)} at its last call.</span>}
            </motion.p>
            {last.roast && (
              <motion.p variants={line(ok)} className="text-sm text-muted [overflow-wrap:anywhere]">
                <bdi>{last.roast}</bdi>
              </motion.p>
            )}
          </>
        ) : (
          <motion.p variants={line(ok)} className="text-muted">
            No calls yet. Its first one is on the way.
          </motion.p>
        )}
        <motion.p variants={line(ok)} className="font-mono text-sm tabular-nums">
          {paused ? "Paused: no calls until you resume." : `Next call in ${countdown(nextSlot(now).getTime() - now)} · watching ${asset === "GOLD" ? "Gold" : asset}`}
        </motion.p>
        {live && live !== "failed" && (
          <motion.p variants={line(ok)} className="text-sm">
            <OraclePrice asset={asset} answerE8={live.answerE8} roundId={live.roundId} updatedAt={live.updatedAt} />
          </motion.p>
        )}
        {live === "failed" && (
          <motion.p variants={line(ok)} className="text-xs text-muted">
            Couldn&apos;t read the live {asset === "GOLD" ? "Gold" : asset} price from QIE just now.
          </motion.p>
        )}
      </motion.div>
    </section>
  );
}
