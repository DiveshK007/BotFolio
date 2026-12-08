import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { CARD, CHIP, SECTION_TITLE } from "@/components/create/controls";
import { EmptyState } from "@/components/ui/EmptyState";
import { ExplorerLink } from "@/components/ui/ExplorerLink";
import { istTime } from "@/lib/bot-record";
import { isAddress, shortHex } from "@/lib/format";
import { fetchPlayer } from "@/lib/player";
import { TEAM_DOC } from "@/lib/stats";

type Props = { params: Promise<{ wallet: string }> };

export const revalidate = 60;

const FAILED = {
  not_live: { title: "Player pages aren't live yet", text: "Every player gets a page with their bot and when they joined. Check back soon." },
  busy: { title: "Lots of people are looking", text: "Too many requests right now. Try again in a minute." },
  error: { title: "We couldn't load this player", text: "The page didn't come back. Try again in a minute. Everything is on QIE mainnet either way." },
};

// Only the short address goes into metadata: the .qie name is untrusted text (#159).
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { wallet } = await params;
  return isAddress(wallet)
    ? { title: `Player ${shortHex(wallet)}`, description: "A BotFolio player's bot and their actions on QIE mainnet. Play money." }
    : { title: "Player not found" };
}

// #422: a player's .qie name, when they first signed something on QIE, and their bot. Server-rendered from GET /player.
export default async function PlayerPage({ params }: Props) {
  const { wallet } = await params;
  if (!isAddress(wallet)) notFound();
  const result = await fetchPlayer(wallet);
  if (result.kind === "not_found") notFound();

  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-[720px] flex-col gap-6 px-(--pad) pb-16 pt-6">
        {result.kind === "ok" ? (
          <>
            <section aria-labelledby="player" className={CARD}>
              <h1 id="player" className="t-h2 [overflow-wrap:anywhere]">
                {result.player.qie_name ? <bdi>{result.player.qie_name}</bdi> : shortHex(result.player.wallet)}
              </h1>
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
                Wallet <ExplorerLink address={result.player.wallet} />
                {result.player.team && (
                  <a href={TEAM_DOC} className={CHIP}>
                    BotFolio team · not counted as independent
                  </a>
                )}
              </p>
              <p>
                {result.player.first_seen ? `First signed on QIE ${istTime(result.player.first_seen)}` : "Hasn't signed anything on QIE yet"}
                {result.player.actions > 0 && (
                  <span className="text-muted">
                    {" "}· {result.player.actions} user-signed {result.player.actions === 1 ? "action" : "actions"}
                  </span>
                )}
              </p>
            </section>
            <section aria-labelledby="bots" className={CARD}>
              <h2 id="bots" className={SECTION_TITLE}>Bot</h2>
              {result.player.bots.length ? (
                <ul className="flex flex-col">
                  {result.player.bots.map((b) => (
                    <li key={b.id}>
                      <Link href={`/bot/${b.id}`} className="flex min-h-11 items-center justify-between gap-3 border-t border-line font-medium text-accent-ink">
                        <span className="[overflow-wrap:anywhere]">
                          <bdi>{b.emoji}</bdi> <bdi>{b.name}</bdi>
                        </span>
                        <span className="shrink-0 font-mono text-xs text-muted">
                          #{b.id}
                          {b.status !== "active" ? ` · ${b.status}` : ""}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted">No bot yet.</p>
              )}
            </section>
          </>
        ) : (
          <EmptyState heading="h1" title={FAILED[result.kind].title} action={{ href: "/leaderboards", label: "See the leaderboards" }}>
            <p>{FAILED[result.kind].text}</p>
          </EmptyState>
        )}
      </main>
    </>
  );
}
