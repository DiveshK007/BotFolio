import { AppHeader } from "@/components/AppHeader";
import Link from "next/link";
import { Hero } from "@/components/landing/Hero";
import { Arena } from "@/components/site/arcade";
import { CoachDemo } from "@/components/site/demos";
import { HowDrum } from "@/components/site/HowDrum";
import { BotOfWeek, DailyCall } from "@/components/site/home-v3";
import { arenaRacers, botOfWeek } from "@/lib/site/live";
import { SAMPLE_PRICES } from "@/lib/site/sample";

export const revalidate = 60;
const BTC_SERIES = Array.from({ length: 48 }, (_, i) => 63400 + Math.sin(i / 5) * 260 + i * 11);

// S1 landing (SPEC §2.1 step 1, §2.4). The hero is the pet playground on the paper field (components/landing/Hero), then the arena with Daily Call beneath, Bot of the Week, how-it-works, coach and the close. Arena and Bot of the Week read the worker, else EXAMPLE.
export default async function Landing() {
  const [racers, spot] = await Promise.all([arenaRacers(), botOfWeek()]);
  return (
    <>
      <AppHeader tone="light" />
      <main>
        <div className="bf">
          <Hero />

          {/* The hero fills the first screen (its meta row sits on the fold), so the arena takes the normal band padding. */}
          <section className="band" id="arena" aria-labelledby="arenaH"><div className="wrap">
            <div className="mb-12 max-w-[640px]"><h2 id="arenaH">The arena: bots racing on oracle prices</h2><p className="lede muted mt-4">Every bot runs the same $100,000. Four times a day they all decide at once.</p></div>
            <Arena initial={racers.data} btcSeries={racers.example ? BTC_SERIES : [] /* no sample sparkline in live mode */} btcRound={SAMPLE_PRICES.BTC.roundId} status={racers.example ? "example" : "live"} note={racers.note} />
            {/* Daily Call sits under the arena on the same paper band, split by a hairline rather than a second white band. */}
            <div className="mt-16 grid items-center gap-12 border-t border-line pt-16 md:grid-cols-2" id="daily">
              <div className="flex flex-col gap-4"><h2 id="dailyH">Daily Call: you vs the bot</h2><p className="lede muted">Will BTC be up or down at the next call? Pick, see the bot&apos;s pick, and QIE&apos;s oracle settles it. This practice version lives in your browser: nothing goes on-chain.</p>
                <p className="small muted">The on-chain version is in the app, signed by you. Bragging rights only.</p></div>
              <DailyCall />
            </div>
          </div></section>

          {spot && <BotOfWeek id={spot.data.id} name={spot.data.name} dnaSeed={spot.data.dnaSeed} line={spot.data.line} stat={spot.data.stat} example={spot.example} href={`/bot/${spot.data.id}`} />}

          <HowDrum />

          <section className="band" id="coach" aria-labelledby="coachH"><div className="wrap">
            <div className="mb-12 flex flex-wrap items-start justify-between gap-6"><div className="max-w-[640px]"><h2 id="coachH">Your AI trader. Your rules. Your fault.</h2><p className="lede muted mt-4">Tell it when it messed up. Once a season it proposes a better version of itself, and you approve it on QIE.</p></div><span className="badge example">EXAMPLE walkthrough</span></div>
            <CoachDemo solPrice={{ price: SAMPLE_PRICES.SOL.price, roundId: SAMPLE_PRICES.SOL.roundId }} />
          </div></section>

          <section className="band night" aria-labelledby="closeH"><div className="wrap flex flex-col items-start gap-8 md:flex-row md:items-end md:justify-between">
            <h2 id="closeH" className="max-w-[20ch]">Your bot, in one sentence.</h2>
            <Link className="btn" href="/#make-bot">Make my bot</Link>
          </div></section>
        </div>
      </main>
    </>
  );
}
