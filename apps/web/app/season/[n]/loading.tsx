import { AppHeader } from "@/components/AppHeader";
import { Bar, SkeletonRegion, SkeletonRows } from "@/components/site/RouteSkeleton";

/** Season: title, the race block, then the standings rows. */
export default function Loading() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-(--page-max) px-(--pad) pb-16 pt-6">
        <SkeletonRegion className="flex flex-col gap-6">
          <Bar w="min(45%, 320px)" h="clamp(32px, 4.6vw, 56px)" />
          <Bar w="min(70%, 480px)" h={18} />
          <Bar h={240} className="mt-4 rounded-r2" />
          <SkeletonRows rows={5} />
        </SkeletonRegion>
      </main>
    </>
  );
}
