"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BotPageView } from "@/components/bot/BotPageView";
import { CARD, ErrorNote, PAGE_TITLE, PRIMARY_LINK, SECTION_TITLE, TEXT_ACTION } from "@/components/create/controls";
import { EmptyState } from "@/components/ui/EmptyState";
import { fetchBotPage, istTime, type BotPage } from "@/lib/bot-record";
import { getOwnerConfig, type OwnerConfig } from "@/lib/config";
import type { BotCardLink } from "@/lib/site/data";
import { REGISTRY_ABI } from "@/lib/create-bot";
import { userMessage } from "@/lib/errors";
import { fetchBigMoves, fetchDailyCall, fetchOwner, type DailyCallToday, type OwnerBot, type PendingBigMove } from "@/lib/owner";
import { createChainClient } from "@/lib/relay-call";
import { shortHex } from "@/lib/format";
import { signOut, useSession, type WalletSession } from "@/lib/wallet";
import { AlertsToggle } from "./AlertsToggle";
import { BigMoveCard } from "./BigMoveCard";
import { DailyCallCard } from "./DailyCallCard";
import { ChallengeButton, CorrectCall, PauseToggle, type OwnerCtx } from "./OwnerActions";
import { NotLive, SessionLoading, SignInCard, type Wallets } from "./relay-ui";
import { ThinkingFeed } from "./ThinkingFeed";

export type MeData =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "no_bot" }
  /** On-chain but not indexed yet: the worker's page appears within a minute. */
  | { kind: "not_indexed"; botId: string }
  | {
      kind: "ok";
      page: BotPage;
      /** null = that owner read failed; the rest still shows. */
      owner: OwnerBot | null;
      daily: DailyCallToday | null;
      /** null = the big-moves read failed: say so, a prompt may be waiting (#89). */
      moves: PendingBigMove[] | null;
      /** null = the cards read failed. */
      cards: BotCardLink[] | null;
    };


async function fetchCards(botId: string): Promise<BotCardLink[]> {
  const r = await fetch(`/api/site/cards?bot=${botId}`);
  const j = r.ok ? ((await r.json()) as { cards?: unknown }) : null;
  if (!Array.isArray(j?.cards)) throw new Error(`cards ${r.status}`);
  return j.cards as BotCardLink[];
}

export async function loadMe(config: OwnerConfig, session: WalletSession): Promise<MeData> {
  const registry = config.targets.BotRegistry;
  if (!registry) return { kind: "error", message: "BotFolio's contracts aren't connected to this site yet." };
  let botId: bigint;
  try {
    botId = await createChainClient().readContract({ address: registry, abi: REGISTRY_ABI, functionName: "botOf", args: [session.address] });
  } catch {
    return { kind: "error", message: "Can't reach QIE right now. Please try again." };
  }
  if (botId === 0n) return { kind: "no_bot" };
  const id = botId.toString();
  const w = config.workerUrl;
  const [page, owner, daily, moves, cards] = await Promise.allSettled([fetchBotPage(id, w), fetchOwner(w, session), fetchDailyCall(w, session), fetchBigMoves(w, session), fetchCards(id)]);
  if (page.status === "rejected" || page.value.kind === "error" || page.value.kind === "busy") return { kind: "error", message: "Your bot's record didn't load. Please try again in a minute." };
  if (page.value.kind === "not_found") return { kind: "not_indexed", botId: id };
  if (page.value.kind === "not_live") return { kind: "error", message: "Bot pages aren't switched on yet." };
  const ok = <T,>(r: PromiseSettledResult<T>) => (r.status === "fulfilled" ? r.value : null);
  return {
    kind: "ok",
    page: page.value.page,
    owner: ok(owner)?.find((b) => b.botId === id) ?? null,
    daily: ok(daily),
    moves: ok(moves)?.filter((m) => m.botId === id) ?? null,
    cards: ok(cards),
  };
}

// The calendar in packages/db/seeds/seasons.sql, minus S0: it stays hidden (#219), so S1's close is the first anyone sees.
const SPRINT_CLOSES = ["2026-11-30", "2026-12-02", "2026-12-04", "2026-12-06"].map((d) => Date.parse(`${d}T21:30:00+05:30`));
const FIRST_WEEKLY_CLOSE = Date.parse("2026-12-13T21:30:00+05:30"); // then every Sunday 21:30 IST
const WEEK_MS = 7 * 24 * 3_600_000;

/** The next season close that shows a result (#360), as ISO. */
export function nextVisibleClose(now: number): string {
  const sprint = SPRINT_CLOSES.find((t) => t > now);
  const weekly = now < FIRST_WEEKLY_CLOSE ? FIRST_WEEKLY_CLOSE : FIRST_WEEKLY_CLOSE + (Math.floor((now - FIRST_WEEKLY_CLOSE) / WEEK_MS) + 1) * WEEK_MS;
  const close = sprint ?? weekly;
  return new Date(close).toISOString();
}

function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** The signed-in body of /me, once loaded. Split out so its states render in tests without a wallet. */
export function MeView({ data, ctx, now, onReload }: { data: MeData; ctx: OwnerCtx; now: number; onReload: () => void }) {
  if (data.kind === "loading") {
    return (
      <div role="status" className={CARD}>
        <div aria-hidden="true" className="flex items-center gap-4">
          <span className="size-14 rounded-r2 bg-surface-2" />
          <span className="h-6 w-2/3 rounded-r1 bg-surface-2" />
        </div>
        <p className="text-sm text-muted">Loading your bot…</p>
      </div>
    );
  }
  if (data.kind === "error") {
    return (
      <div className="flex flex-col gap-3">
        <ErrorNote>{data.message}</ErrorNote>
        <button type="button" onClick={onReload} className={`${TEXT_ACTION} self-start`}>
          Try again
        </button>
      </div>
    );
  }
  if (data.kind === "no_bot") {
    return (
      <EmptyState title="Your bot lives here once you make one." action={{ href: "/create", label: "Make my bot" }} link={{ href: "/leaderboards", label: "See the leaderboards" }}>
        <p>Describe it in one sentence. It takes about 30 seconds and zero real money is at risk.</p>
      </EmptyState>
    );
  }
  if (data.kind === "not_indexed") {
    return (
      <section role="status" className={CARD}>
        <h2 className={SECTION_TITLE}>Bot #{data.botId} is on QIE</h2>
        <p className="text-muted">Its page shows up here within a minute, once we&apos;ve read it from the chain.</p>
        <button type="button" onClick={onReload} className={`${TEXT_ACTION} self-start`}>
          Check again
        </button>
      </section>
    );
  }

  const { page, owner, daily, moves, cards } = data;
  const botId = page.bot.id;
  const dailyBot = daily?.bots.find((b) => b.botId === botId);
  const proposal = owner?.proposal;
  const season = page.seasons[0];

  const panel = (
    <>
      {moves === null ? (
        <NotLive>Big moves waiting for your OK didn&apos;t load. Reload the page in a minute.</NotLive>
      ) : (
        moves.map((m) => <BigMoveCard key={m.orderId} ctx={ctx} move={m} now={now} />)
      )}
      <section aria-labelledby="controls" className={CARD}>
        <h2 id="controls" className={SECTION_TITLE}>
          Your controls
        </h2>
        <PauseToggle ctx={ctx} botId={botId} status={page.bot.status} />
        <AlertsToggle ctx={ctx} />
        <Link href={`/bot/${botId}`} className={`${TEXT_ACTION} self-start`}>
          See its public page
        </Link>
      </section>
      <ThinkingFeed page={page} now={now} />
      {owner ? (
        <DailyCallCard ctx={ctx} bot={owner} state={dailyBot?.state ?? (daily ? "waiting" : null)} closesAt={daily?.closesAt ?? null} now={now} />
      ) : (
        <NotLive>Daily Call and your season scores didn&apos;t load. Reload the page in a minute.</NotLive>
      )}
      <section aria-labelledby="season" className={CARD}>
        <h2 id="season" className={SECTION_TITLE}>
          Season
        </h2>
        {proposal ? (
          <>
            <p>
              Your bot&apos;s v{proposal.version} is ready: {proposal.config.changes.length || "no"} change{proposal.config.changes.length === 1 ? "" : "s"}.
            </p>
            <p className="text-xs text-muted">Approve by {istTime(proposal.approveBy)}, or it keeps v{proposal.config.from.version}.</p>
            <Link href={`/season/${proposal.config.season}`} className={PRIMARY_LINK}>
              See the v{proposal.version} diff
            </Link>
          </>
        ) : season ? (
          <Link href={`/season/${season.season}`} className={`${TEXT_ACTION} self-start`}>
            Season {season.season} result
          </Link>
        ) : (
          <p className="text-sm text-muted">Your first season result comes at the next close, {istTime(nextVisibleClose(now))}.</p>
        )}
      </section>
      <section aria-labelledby="cards" className={CARD}>
        <h2 id="cards" className={SECTION_TITLE}>
          Your cards
        </h2>
        {cards === null ? (
          <p className="text-sm text-muted">Your cards didn&apos;t load. Reload the page in a minute.</p>
        ) : cards.length === 0 ? (
          <p className="text-sm text-muted">Your first card appears after your bot&apos;s first trade.</p>
        ) : (
          <ul className="flex flex-col">
            {cards.map((c) => (
              <li key={c.id}>
                <Link href={`/card/${encodeURIComponent(c.id)}`} className="flex min-h-11 items-center justify-between gap-3 border-t border-line font-medium text-accent-ink">
                  <span>{c.headline}</span>
                  <span className="shrink-0 font-mono text-xs text-muted">{istTime(c.createdAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="challenge" className={CARD}>
        <h2 id="challenge" className={SECTION_TITLE}>
          Challenge a friend
        </h2>
        <ChallengeButton ctx={ctx} botId={botId} />
      </section>
    </>
  );

  return (
    <BotPageView
      page={page}
      afterBot={panel}
      callAction={(d) => <CorrectCall key={d.id} ctx={ctx} botId={botId} decisionUuid={d.id} />}
    />
  );
}

/** S3 /me (SPEC §2.4, #77): the owner's bot, its prompts and every coaching action. */
export function MeScreen() {
  const [config] = useState(getOwnerConfig);
  const { session, loading } = useSession();
  const [data, setData] = useState<MeData>({ kind: "loading" });
  const now = useNow();

  const load = useCallback(() => {
    if (!config || !session) return;
    let live = true; // a load still running after sign-out or a new sign-in must not show the old bot
    loadMe(config, session).then(
      (d) => live && setData(d),
      (e: unknown) => live && setData({ kind: "error", message: userMessage(e) }),
    );
    return () => {
      live = false;
    };
  }, [config, session]);
  useEffect(load, [load]);
  const reload = () => {
    setData({ kind: "loading" });
    load();
  };
  // shortcut: a failed Privy logout leaves them signed in with no message; they can tap again.
  const out = () => void signOut().then(() => setData({ kind: "loading" }), () => {});

  if (!config) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className={PAGE_TITLE}>Your bot</h1>
        <NotLive>BotFolio&apos;s contracts and relayer aren&apos;t connected to this site yet.</NotLive>
        <Link href="/leaderboards" className={`${TEXT_ACTION} self-start`}>See the leaderboards</Link>
      </div>
    );
  }
  if (!session) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className={PAGE_TITLE}>Your bot</h1>
        {loading ? <SessionLoading /> : <MeSignIn />}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <h1 className={PAGE_TITLE}>Your bot</h1>
      <SignedInAs address={session.address} onSignOut={out} />
      <MeView data={data} ctx={{ config, session }} now={now} onReload={reload} />
    </div>
  );
}

/** New users go to the home page first: its sign-up has the 18+ / Terms tick that this card doesn't (#93). */
export function MeSignIn({ wallets }: { wallets?: Wallets }) {
  return (
    <>
      <section className={CARD}>
        <h2 className={SECTION_TITLE}>New here?</h2>
        <p className="text-muted">Make your bot first. Describe it in one sentence on the home page.</p>
        <Link href="/" className={PRIMARY_LINK}>
          Make my bot
        </Link>
      </section>
      <SignInCard why="Already have a bot? Sign in to see it, answer its prompts and coach it." wallets={wallets} />
    </>
  );
}

export function SignedInAs({ address, onSignOut }: { address: string; onSignOut: () => void }) {
  return (
    <p className="flex flex-wrap items-center justify-between gap-x-3 text-sm text-muted">
      <span>
        Signed in as <span className="font-mono" title={address}>{shortHex(address)}</span>
      </span>
      <button type="button" onClick={onSignOut} className={TEXT_ACTION}>
        Sign out
      </button>
    </p>
  );
}
