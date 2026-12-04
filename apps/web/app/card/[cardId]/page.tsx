import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CARD_SIZES } from "@botfolio/shared";
import { isRenderedKind } from "@/app/api/card/render";
import { FlipCard } from "@/components/site/interactive";
import { ErrorFallback, StatusBadge } from "@/components/site/ui";
import { getCard } from "@/lib/site/data";
import { SiteHeader } from "@/components/site/SiteHeader";

/** S7 card landing. Its link preview is the card PNG from /api/card/[cardId], for the kinds that route draws. */
export const revalidate = 3600;
type P = { params: Promise<{ cardId: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { cardId } = await params; const c = await getCard(cardId);
  const title = c.data ? `${c.data.bot.name}: ${c.data.headline}` : "Verify a card";
  const description = "Every BotFolio card carries its receipts. Flip it to see the transactions on QIE.";
  // Example cards have no PNG (the route only draws real ids); they keep the site-wide image from app/opengraph-image.
  if (c.status !== "live" || !c.data || !isRenderedKind(c.data.kind)) return { title, description };
  const image = { url: `/api/card/${encodeURIComponent(cardId)}`, ...CARD_SIZES.og, alt: title };
  return {
    title, description,
    openGraph: { siteName: "BotFolio", type: "website", title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function CardPage({ params }: P) {
  const { cardId } = await params;
  const c = await getCard(cardId);
  if (c.notFound) notFound();
  return (
    <>
      <SiteHeader current="/card" />
      <main className="mx-auto w-full max-w-[1280px] px-4 pb-24 sm:px-8">
        <div className="grid grid-cols-1 gap-10 py-12 md:grid-cols-12 md:items-center md:py-16">
          <div className="flex flex-col items-start gap-5 md:col-span-5">
            <StatusBadge status={c.status} exampleText="EXAMPLE CARD" />
            <h1 className="font-display text-[clamp(32px,4.6vw,56px)] font-medium leading-[1.04] tracking-[-0.035em]">
              A friend sent you this. Is it real?
            </h1>
            <p className="max-w-[64ch] text-[18px] leading-normal text-muted">
              Every BotFolio card carries its receipts. Flip it to see the transactions it cites and what each one proves.
            </p>
            <Link
              className="inline-flex min-h-11 items-center rounded-r2 bg-ink px-5 font-mono text-[13px] font-medium uppercase tracking-[0.06em] text-paper"
              href="/"
            >
              Make a bot that beats mine
            </Link>
          </div>
          <div className="flex flex-col gap-4 md:col-span-6 md:col-start-7">
            {c.status === "error" && <ErrorFallback what="This card" source={c.source} />}
            {c.data && <FlipCard card={c.data} status={c.status} />}
          </div>
        </div>
      </main>
    </>
  );
}
