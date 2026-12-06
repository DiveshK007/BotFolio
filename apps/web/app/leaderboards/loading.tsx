import { AppHeader } from "@/components/AppHeader";
import { SkeletonHeader, SkeletonRegion, SkeletonRows } from "@/components/site/RouteSkeleton";

export default function Loading() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-(--page-max) px-(--pad) pb-24">
        <SkeletonRegion>
          <SkeletonHeader />
          <SkeletonRows rows={8} className="mt-6" />
        </SkeletonRegion>
      </main>
    </>
  );
}
