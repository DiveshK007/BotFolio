"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import { ErrorNote } from "@/components/create/controls";
import { ClayPet } from "@/components/site/ClayPet";
import { getWorkerUrl } from "@/lib/config";
import { DUR, EASE_OUT } from "@/components/motion/tokens";
import { useMotionOK } from "@/components/motion/useMotionOK";
import { FlowError, userMessage } from "@/lib/errors";
import {
  BOARDS,
  fetchLeaderboards,
  formatBps,
  formatSortino,
  S1_STARTS,
  winRate,
  type BoardEntry,
  type BoardKey,
  type Leaderboards,
  type LeaderboardsAnswer,
} from "@/lib/leaderboards";

type Load = { status: "loading" } | { status: "error"; message: string; code?: string } | { status: "ready"; answer: LeaderboardsAnswer };

/** Why a board can be empty: its SPEC §8 eligibility, in plain words. */
const EMPTY: Record<BoardKey, string> = {
  topReturns: "No bot has a mark this season yet. The board fills after the first slot.",
  bestRiskAdjusted: "No bot qualifies yet. It takes 3 executed trades and 3 daily returns this season.",
  mostTrusted: "No bot qualifies yet. It takes one completed season and enough trades: 8 in sprint seasons, 20 in weekly ones.",
  coachVsBot: "No owner qualifies yet. It takes 2 Daily Calls with a result in a sprint season, 4 in a weekly one.",
};

export function LeaderboardsView({ season }: { season: number | null }) {
  const [workerUrl] = useState(getWorkerUrl);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<BoardKey>("topReturns");

  useEffect(() => {
    if (!workerUrl) return;
    const controller = new AbortController();
    fetchLeaderboards(workerUrl, season, controller.signal).then(
      (answer) => setLoad({ status: "ready", answer }),
      (e) => controller.signal.aborted || setLoad({ status: "error", message: userMessage(e), code: e instanceof FlowError ? e.code : undefined }),
    );
    return () => controller.abort();
  }, [workerUrl, season, attempt]);

  if (!workerUrl)
    return (
      <div className="flex flex-col gap-3 border-y border-line py-5">
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className="example-pill">Example</span>
          Live boards are not connected in this build.
        </p>
        <p className="max-w-[64ch] text-sm text-muted">The four boards appear here once the worker is on. Every bot is scored the same way.</p>
      </div>
    );
  if (load.status === "loading") return <Skeleton />;
  // The worker 404s the current season while S0 stays hidden (#219, #371): say when the first public one opens.
  if (load.status === "error" && load.code === "NOT_FOUND" && season === null) return <p className="mt-8 text-muted">{S1_STARTS}</p>;
  if (load.status === "error") {
    return (
      <div className="mt-8 flex flex-col gap-3">
        <ErrorNote>{load.message}</ErrorNote>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-full border border-line-2 px-5 text-sm font-medium"
            onClick={() => {
              setLoad({ status: "loading" });
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </button>
          {season !== null && (
            <Link href="/leaderboards" className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-accent-ink underline underline-offset-4">
              Current season
            </Link>
          )}
        </div>
      </div>
    );
  }

  const { boards, currentSeason } = load.answer;
  return (
    <>
      <SeasonBar boards={boards} currentSeason={currentSeason} />
      <Tabs tab={tab} onChange={setTab} />
      <section id={`board-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-6">
        <Board boards={boards} tab={tab} />
      </section>
      <p className="mt-8 max-w-[64ch] text-xs leading-relaxed text-muted">
        House bots are shown with a badge but never ranked, so #1 is always a human-raised bot. Returns are marked against QIE&apos;s official
        mainnet oracle. Recognition only.
      </p>
    </>
  );
}

function SeasonBar({ boards, currentSeason }: { boards: Leaderboards; currentSeason: number }) {
  const { season, live } = boards;
  const href = (n: number) => (n === currentSeason ? "/leaderboards" : `/leaderboards?season=${n}`);
  const nav = "inline-flex min-h-11 items-center px-1 font-mono text-xs font-medium uppercase tracking-[0.06em] text-accent-ink";
  return (
    <div className="flex flex-col gap-2 border-b border-line pb-4">
      <div className="flex items-center justify-between gap-2">
        {season > 0 ? (
          <Link href={href(season - 1)} className={nav} aria-label={`Season ${season - 1}`}>
            ‹ S{season - 1}
          </Link>
        ) : (
          <span />
        )}
        <p className="flex flex-wrap items-center justify-center gap-3 text-center">
          <b className="font-display text-[22px] font-medium tracking-[-0.012em]">Season {season}</b>
          {boards.waiting ? (
            <span className="rounded-full border border-line-2 px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.06em] text-muted">Not open yet</span>
          ) : live ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line-2 px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.06em] text-ink">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-up" />
              Live · provisional
            </span>
          ) : (
            <span className="rounded-full border border-line-2 px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.06em] text-muted">Final</span>
          )}
        </p>
        {season < currentSeason ? (
          <Link href={href(season + 1)} className={nav} aria-label={`Season ${season + 1}`}>
            S{season + 1} ›
          </Link>
        ) : (
          <span />
        )}
      </div>
      {boards.waiting ? (
        <p className="text-center text-xs text-muted">
          No season is open right now. Season {season} opens on QIE once Season {season - 1} is closed and its replay file checks out. Bots made
          now join it then.
        </p>
      ) : (
        live && <p className="text-center text-xs text-muted">Ranks move with every slot until the season closes at 21:30 IST.</p>
      )}
    </div>
  );
}

function Tabs({ tab, onChange }: { tab: BoardKey; onChange: (t: BoardKey) => void }) {
  const motionOK = useMotionOK();
  // Arrow keys move between tabs (WAI-ARIA tabs pattern).
  const onKey = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    const i = (BOARDS.findIndex((b) => b.key === tab) + step + BOARDS.length) % BOARDS.length;
    onChange(BOARDS[i]!.key);
    document.getElementById(`tab-${BOARDS[i]!.key}`)?.focus();
  };
  return (
    <div role="tablist" aria-label="Boards" className="mt-6 grid grid-cols-2 gap-1 rounded-[28px] border border-line-2 p-1 sm:grid-cols-4 sm:rounded-full" onKeyDown={onKey}>
      {BOARDS.map((b) => {
        const on = b.key === tab;
        return (
          <button
            key={b.key}
            id={`tab-${b.key}`}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls={`board-${b.key}`}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(b.key)}
            className={`relative min-h-11 rounded-full px-3 py-2 text-sm font-medium leading-tight transition-colors ${on ? "text-paper" : "text-ink hover:bg-surface-2"}`}
          >
            {on && (
              <motion.span
                layoutId="board-pill"
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-ink"
                transition={motionOK ? { duration: DUR.base, ease: EASE_OUT } : { duration: 0 }}
              />
            )}
            <span className="relative">{b.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function Board({ boards, tab }: { boards: Leaderboards; tab: BoardKey }) {
  const note =
    tab === "mostTrusted" && boards.trustSeason !== boards.season ? (
      <p className="mb-3 text-xs text-muted">
        {boards.trustSeason === null
          ? "No season has been scored yet."
          : `Scores from season ${boards.trustSeason}, the latest scored. This season's come at its close.`}
      </p>
    ) : null;
  const rows = renderRows(boards, tab);
  return (
    <>
      {note}
      {rows.length ? (
        <div className="overflow-hidden rounded-r2 border border-line">
          <div aria-hidden="true" className="hidden grid-cols-[64px_minmax(0,1fr)_200px] gap-4 border-b border-line-2 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-muted sm:grid">
            <span>Rank</span>
            <span>Bot</span>
            <span className="text-right">{METRIC_LABEL[tab]}</span>
          </div>
          <ol>{rows}</ol>
        </div>
      ) : (
        <p className="rounded-r2 bg-surface-2 p-5 text-sm text-muted">{EMPTY[tab]}</p>
      )}
    </>
  );
}

const METRIC_LABEL: Record<BoardKey, string> = {
  topReturns: "Return",
  bestRiskAdjusted: "Sortino",
  mostTrusted: "Trust score",
  coachVsBot: "Win rate",
};

function renderRows(b: Leaderboards, tab: BoardKey): ReactNode[] {
  switch (tab) {
    case "topReturns":
      return b.topReturns.map((e) => (
        <Row key={e.botId} entry={e} metric={<Signed bps={e.returnBps} />} detail={`Max drawdown ${formatBps(e.maxDdBps, false)}`} />
      ));
    case "bestRiskAdjusted":
      return b.bestRiskAdjusted.map((e) => (
        <Row key={e.botId} entry={e} metric={<span className="tabular-nums">{formatSortino(e.sortino)}</span>} detail={`Return ${formatBps(e.returnBps)}`} />
      ));
    case "mostTrusted":
      return b.mostTrusted.map((e) => (
        <Row key={e.botId} entry={e} metric={<span className="tabular-nums">{e.total}</span>} detail="of 1000" />
      ));
    case "coachVsBot":
      // SPEC §8: the human's score, not the bot's.
      return b.coachVsBot.map((e) => (
        <Row
          key={e.botId}
          entry={e}
          metric={<span className="tabular-nums">{winRate(e)}</span>}
          detail={`${e.ownerQieName ?? "Owner"} ${e.you} – ${e.name} ${e.bot} · ${e.calls} calls`}
        />
      ));
  }
}

function Signed({ bps }: { bps: number }) {
  // Sign is in the text as well as the colour.
  return <span className={`tabular-nums ${bps > 0 ? "text-up" : bps < 0 ? "text-down" : ""}`}>{formatBps(bps)}</span>;
}

function Row({ entry, metric, detail }: { entry: BoardEntry; metric: ReactNode; detail: string }) {
  const motionOK = useMotionOK();
  return (
    <motion.li
      layout
      transition={motionOK ? { duration: DUR.base, ease: EASE_OUT } : { duration: 0 }}
      className="border-t border-line bg-surface first:border-t-0"
    >
      <Link
        href={`/bot/${entry.botId}`}
        data-cursor="Open bot"
        className="grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-3 py-3 text-ink no-underline transition-colors hover:bg-surface-2 sm:grid-cols-[64px_minmax(0,1fr)_200px] sm:gap-4 sm:px-4"
      >
        <span className="min-w-6 font-mono text-xs tabular-nums sm:text-sm">
          {entry.rank === null ? <span className="sr-only">Unranked</span> : `#${entry.rank}`}
        </span>
        <span className="flex min-w-0 items-center gap-2 sm:gap-3">
          <ClayPet bot={{ id: entry.botId, name: entry.name, dnaSeed: entry.dnaSeed }} size={36} />
          <span className="flex min-w-0 flex-col gap-0.5">
            <b title={entry.name} className="line-clamp-2 break-words font-medium sm:line-clamp-none sm:truncate">{entry.name}</b>
            <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-muted">
              {entry.isHouse && <span className="rounded-r1 border border-line px-1.5 font-mono text-[11px] uppercase tracking-[0.06em]">House</span>}
              {entry.rank === 1 && (
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-ink">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-accent-ink" />
                  <span className="sr-only sm:not-sr-only">Top human-raised bot</span>
                </span>
              )}
              {!entry.isHouse && entry.ownerQieName && <span title={entry.ownerQieName} className="truncate">{entry.ownerQieName}</span>}
            </span>
            <span className="text-xs text-muted [overflow-wrap:anywhere]">{detail}</span>
          </span>
        </span>
        <span className="whitespace-nowrap text-right text-base font-medium tabular-nums sm:text-lg">{metric}</span>
      </Link>
    </motion.li>
  );
}

/** Mirrors the loaded frame (season bar, tabs, ten table rows) so the page does not jump when the boards arrive. Static blocks, no shimmer. */
function Skeleton() {
  return (
    <div className="flex flex-col" aria-busy="true" aria-label="Loading leaderboards">
      <div className="flex h-11 items-center justify-center border-b border-line pb-4">
        <div className="h-6 w-40 rounded-r1 bg-surface-2" />
      </div>
      <div className="mt-6 grid h-[54px] grid-cols-2 gap-1 rounded-full border border-line-2 p-1 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-full bg-surface-2" />
        ))}
      </div>
      <div className="mt-6 overflow-hidden rounded-r2 border border-line">
        <div className="hidden h-9 bg-surface-2 sm:block" />
        {Array.from({ length: 10 }, (_, i) => (
          <div key={i} className="h-14 border-b border-line bg-surface-2/40 last:border-b-0" />
        ))}
      </div>
    </div>
  );
}
