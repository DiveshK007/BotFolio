import { AppHeader } from "@/components/AppHeader";
import { Bar, SkeletonHeader, SkeletonRegion, SkeletonRows } from "@/components/site/RouteSkeleton";

/** The judges tour block sits under the header; the trades table below it. */
export default function Loading() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-(--page-max) px-(--pad) pb-24">
        <SkeletonRegion>
          <SkeletonHeader wide />
          <Bar h={360} className="mt-8 rounded-r2" />
          <SkeletonRows rows={5} className="mt-10" />
        </SkeletonRegion>
      </main>
    </>
  );
}
