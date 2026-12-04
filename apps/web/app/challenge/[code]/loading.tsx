import { AppHeader } from "@/components/AppHeader";
import { Bar, SkeletonRegion } from "@/components/site/RouteSkeleton";

/** Challenge: the bot summary card and the head-to-head block. */
export default function Loading() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-[1120px] px-4 pb-16 pt-6 md:px-8">
        <SkeletonRegion className="flex flex-col gap-6">
          <Bar w="min(50%, 360px)" h={32} />
          <Bar h={200} className="rounded-r2" />
          <Bar h={140} className="rounded-r2" />
        </SkeletonRegion>
      </main>
    </>
  );
}
