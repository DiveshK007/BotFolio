"use client";
import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { CARD, GHOST, PAGE_TITLE, PRIMARY_LINK } from "@/components/create/controls";

/** Any page that throws lands here, inside the root layout, so the nav and play-money footer stay. */
export default function RootError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-(--page-max) px-(--pad) pb-16 pt-6">
        <section className={`${CARD} p-6 md:flex-row md:items-end md:justify-between md:gap-8 md:p-8`}>
          <div className="flex max-w-2xl flex-col gap-3">
            <h1 className={PAGE_TITLE}>This page failed to load</h1>
            <p className="text-muted">
              Something broke while this page was being shown. Try again. Your bot and its trades are still on QIE mainnet either way.
            </p>
          </div>
          <div className="mt-2 flex flex-wrap gap-3 md:mt-0 md:shrink-0">
            <button type="button" onClick={reset} className={PRIMARY_LINK}>
              Try again
            </button>
            <Link href="/" className={`${GHOST} w-full sm:w-auto`}>
              Go home
            </Link>
          </div>
        </section>
      </main>
    </>
  );
}
