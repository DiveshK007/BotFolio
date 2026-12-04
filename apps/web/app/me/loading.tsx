import { AppHeader } from "@/components/AppHeader";
import { Bar, SkeletonRegion } from "@/components/site/RouteSkeleton";

/** My bot: the bot card row and the season list, at the same 1120 px container as the page. */
export default function Loading() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-[1120px] px-4 pb-16 pt-6 md:px-8">
        <SkeletonRegion className="flex flex-col gap-6">
          <Bar w="min(40%, 280px)" h={32} />
          <Bar h={160} className="rounded-r2" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Bar h={120} className="rounded-r2" />
            <Bar h={120} className="rounded-r2" />
          </div>
        </SkeletonRegion>
      </main>
    </>
  );
}
