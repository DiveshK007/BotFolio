import type { Metadata } from "next";
import { SiteHeader } from "@/components/site/SiteHeader";
import { dexBots } from "@/lib/site/live";
import { DexBrowser } from "./DexBrowser";

export const metadata: Metadata = { title: "Bot Dex", description: "Every BotFolio bot, drawn from its own DNA. Filter by trait and find the weird ones." };
export const revalidate = 300;

export default async function Dex() {
  const bots = await dexBots();
  return (
    <>
      <SiteHeader current="/dex" />
      <main className="mx-auto w-full max-w-[1280px] px-4 pb-24 sm:px-8">
        <header className="grid grid-cols-1 gap-6 border-b border-line py-12 md:grid-cols-12 md:items-end md:py-16">
          <div className="flex flex-col gap-4 md:col-span-9">
            <h1 className="font-display text-[clamp(32px,4.6vw,56px)] font-medium leading-[1.04] tracking-[-0.035em]">
              Bot Dex
            </h1>
            <p className="max-w-[64ch] text-[18px] leading-normal text-muted">
              Every bot, drawn from its own DNA. Filter by trait and find the weird ones.
            </p>
          </div>
        </header>
        <div className="py-8">
          <DexBrowser bots={bots.data} example={bots.example} />
        </div>
      </main>
    </>
  );
}
