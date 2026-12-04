import { AppHeader } from "@/components/AppHeader";
import { Bar, SkeletonHeader, SkeletonRegion } from "@/components/site/RouteSkeleton";

/** Bot Dex is a grid of bot cards; the blocks sit at the card grid's columns. */
export default function Loading() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-[1280px] px-4 pb-24 sm:px-8">
        <SkeletonRegion>
          <SkeletonHeader />
          <div className="mt-8 flex items-center gap-3">
            <Bar w="96px" h={36} />
            <Bar w="72px" h={36} />
            <Bar w="72px" h={36} />
          </div>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <Bar key={i} h={180} className="rounded-r2" />
            ))}
          </div>
        </SkeletonRegion>
      </main>
    </>
  );
}
