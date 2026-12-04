import { AppHeader } from "@/components/AppHeader";
import { SkeletonHeader, SkeletonRegion, SkeletonRows } from "@/components/site/RouteSkeleton";

export default function Loading() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-[1280px] px-4 pb-24 sm:px-8">
        <SkeletonRegion>
          <SkeletonHeader />
          <SkeletonRows rows={8} className="mt-6" />
        </SkeletonRegion>
      </main>
    </>
  );
}
