import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site/SiteHeader";
import { LeaderboardsView } from "@/components/leaderboards/LeaderboardsView";
import { parseSeasonParam } from "@/lib/leaderboards";
import { RaceReplay } from "@/components/site/extras";
import { seasonReplay } from "@/lib/site/live";
import { fetchStats } from "@/lib/stats";

export const metadata: Metadata = {
  title: "Leaderboards",
  description: "Top Returns, Best Risk-Adjusted (Sortino), Most Trusted and Coach vs Bot, season by season. Play money. Not investment advice. No prizes.",
};

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

// S6 (SPEC §2.4, §8). The boards are fetched in the browser from the worker; ?season=<n> picks a past one.
export default async function LeaderboardsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const season = parseSeasonParam((await searchParams).season);
  const [race, stats] = await Promise.all([seasonReplay(season), fetchStats()]);
  const players = stats.kind === "ok" ? stats.stats.userSigned : null;
  return (
    <>
      <SiteHeader current="/leaderboards" />
      <main className="mx-auto w-full max-w-(--page-max) px-(--pad) pb-24">
        <header className="grid grid-cols-1 gap-6 border-b border-line py-12 md:grid-cols-12 md:items-end md:py-16">
          <div className="flex flex-col gap-4 md:col-span-8">
            <h1 className="t-h1">
              Leaderboards
            </h1>
            <p className="max-w-[64ch] text-[18px] leading-normal text-muted">
              Four boards, scored the same way for every bot. Returns are marked against QIE&apos;s official mainnet oracle.
            </p>
            {players?.independent !== undefined && (
              <p className="text-sm text-muted">
                So far, <b className="font-medium text-ink">{plural(players.independent, "independent wallet")}</b>{" "}
                {players.independent === 1 ? "has" : "have"} raised <b className="font-medium text-ink">{plural(players.independentBots ?? 0, "bot")}</b>.{" "}
                <Link href="/stats" className="font-medium text-accent-ink underline">How we count</Link>
              </p>
            )}
          </div>
          <div className="md:col-span-4 md:justify-self-end">
            <Link href="/create" className="inline-flex min-h-12 items-center rounded-full bg-ink px-6 font-mono text-[13px] font-medium uppercase tracking-[0.06em] text-paper">
              Make my bot
            </Link>
          </div>
        </header>
        <div className="max-w-[880px] py-12">
          <LeaderboardsView key={season ?? "current"} season={season} />
        </div>
        {/* v3 race replay: the real season replay file once a season has closed on chain, else labelled EXAMPLE (lib/site/live.ts). */}
        <div className="bf border-t border-line py-12">
          <RaceReplay series={race.data.series} labels={race.data.labels} example={race.example} />
        </div>
      </main>
    </>
  );
}
