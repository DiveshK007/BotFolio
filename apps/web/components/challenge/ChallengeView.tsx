import { ExplorerLink } from "@/components/ui/ExplorerLink";
import { CARD, CHIP, PAGE_TITLE } from "@/components/create/controls";
import type { ChallengeSide, PublicChallenge } from "@/lib/owner";
import { ChallengeAccept } from "./ChallengeAccept";

function Bot({ side, won }: { side: ChallengeSide; won: boolean }) {
  return (
    <a href={`/bot/${side.botId}`} className="flex min-h-14 items-center gap-3 rounded-r2 border border-line p-3 transition-colors hover:bg-surface-2">
      <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-r2 border border-line bg-surface-2 font-mono text-xs text-muted">
        #{side.botId}
      </span>
      <b className="min-w-0 font-medium [overflow-wrap:anywhere]">
        <bdi>{side.name}</bdi>
      </b>
      {won && <span className={`${CHIP} ml-auto border-ink text-ink`}>Won</span>}
    </a>
  );
}

/**
 * S10 challenge landing (SPEC §2.5). Bot names are LLM output from user text (#159): JSX text only.
 * No stakes, no prizes: the result is the two bots' returns over the same season.
 * Desktop: the matchup on the left, the accept step on the right. Mobile: one column in that order.
 */
export function ChallengeView({ challenge: c }: { challenge: PublicChallenge }) {
  return (
    <div className="grid gap-6 min-[980px]:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] min-[980px]:items-start min-[980px]:gap-x-10">
      <div className="flex flex-col gap-6">
        <h1 className={`${PAGE_TITLE} [overflow-wrap:anywhere]`}>
          <bdi>{c.challenger.name}</bdi> challenges your bot
        </h1>
        <section aria-labelledby="matchup" className={CARD}>
          <h2 id="matchup" className="sr-only">
            The two bots
          </h2>
          <p className="text-sm text-muted">Season {c.season}: whichever bot returns more wins. Same oracle prices, no extra trading. Recognition only.</p>
          <Bot side={c.challenger} won={c.winnerBotId === c.challenger.botId} />
          {c.opponent ? <Bot side={c.opponent} won={c.winnerBotId === c.opponent.botId} /> : <p className="rounded-r2 border border-dashed border-line p-3 text-muted">Your bot here?</p>}
          <p className="flex flex-wrap gap-3 text-sm">
            {c.createTx && <ExplorerLink tx={c.createTx} label="Challenge on explorer" />}
            {c.acceptTx && <ExplorerLink tx={c.acceptTx} label="Accepted on explorer" />}
          </p>
        </section>
      </div>
      <div className="flex flex-col gap-4">
        {c.status === "open" && <ChallengeAccept challenge={c} />}
        {c.status === "accepted" && <p className={`${CARD} text-sm`}>Accepted. The result comes at the season {c.season} close (21:30 IST).</p>}
        {c.status === "settled" && <p className={`${CARD} text-sm`}>Settled at the season {c.season} close. Rematch next season from your bot&apos;s page.</p>}
        {c.status === "expired" && <p className={`${CARD} text-sm text-muted`}>This challenge expired without an opponent.</p>}
      </div>
    </div>
  );
}
