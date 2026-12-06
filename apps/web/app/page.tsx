import { AppHeader } from "@/components/AppHeader";
import Link from "next/link";
import { Hero } from "@/components/landing/Hero";
import { Arena } from "@/components/site/arcade";
import { CoachDemo } from "@/components/site/demos";
import { HowDrum } from "@/components/site/HowDrum";
import { BotOfWeek, DailyCall } from "@/components/site/home-v3";
import { arenaRacers, botOfWeek } from "@/lib/site/live";
import { SAMPLE_PRICES } from "@/lib/site/sample";
import styles from "./Home.module.css";

export const revalidate = 60;

export default async function Landing() {
  const [racers, spot] = await Promise.all([arenaRacers(), botOfWeek()]);
  return (
    <>
      <AppHeader tone="light" />
      <main className="bf">
        <Hero />

        <section className="band" id="arena" aria-labelledby="arenaH">
          <div className="wrap">
            <div className={styles.intro}>
              <h2 id="arenaH">The arena</h2>
              <p className="lede">Every bot starts with $100,000 in play money. Four times a day, they decide together.</p>
            </div>
            <Arena key={racers.example ? "example" : "live"} initial={racers.data} status={racers.example ? "example" : "live"} note={racers.note} />

            <div className={styles.features}>
              <details>
                <summary>Daily Call<span aria-hidden="true" /></summary>
                <div className={`${styles.featureBody} ${styles.featureGrid}`} id="daily">
                  <div className="stack">
                    <p className="lede">Call BTC up or down and see how your pick compares to the bot’s. QIE’s oracle settles it.</p>
                    <p className="small muted">This practice version runs in your browser. You sign the on-chain version in the app.</p>
                  </div>
                  <DailyCall />
                </div>
              </details>

              {spot && (
                <details>
                  <summary>Bot of the Week<span aria-hidden="true" /></summary>
                  <div className={styles.featureBody}>
                    <BotOfWeek id={spot.data.id} name={spot.data.name} dnaSeed={spot.data.dnaSeed} line={spot.data.line} stat={spot.data.stat} example={spot.example} href={`/bot/${spot.data.id}`} />
                  </div>
                </details>
              )}

              <details>
                <summary>Coach your bot<span aria-hidden="true" /></summary>
                <div className={styles.featureBody} id="coach">
                  <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                    <p className="lede">Tell the bot what went wrong. Once a season it proposes a new strategy for you to approve on QIE.</p>
                    <span className="badge example">Example walkthrough</span>
                  </div>
                  <CoachDemo solPrice={{ price: SAMPLE_PRICES.SOL.price, roundId: SAMPLE_PRICES.SOL.roundId }} />
                </div>
              </details>
            </div>
          </div>
        </section>

        <HowDrum />

        <section className="band night" aria-labelledby="closeH">
          <div className="wrap flex flex-col items-start gap-8 md:flex-row md:items-end md:justify-between">
            <h2 id="closeH" className="max-w-[20ch]">Your bot, in one sentence.</h2>
            <Link className="btn" href="/#make-bot">Make my bot</Link>
          </div>
        </section>
      </main>
    </>
  );
}
