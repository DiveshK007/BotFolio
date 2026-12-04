import { AppHeader } from "@/components/AppHeader";
import { Bar, SkeletonRegion } from "@/components/site/RouteSkeleton";

/** Fallback for routes without their own loading.tsx: the nav, then one generic band of blocks. */
export default function Loading() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-[1120px] px-4 pb-16 pt-6 md:px-8">
        <SkeletonRegion className="flex flex-col gap-6 py-12">
          <Bar w="min(50%, 320px)" h="clamp(32px, 4.6vw, 56px)" />
          <Bar w="min(70%, 480px)" h={18} />
        </SkeletonRegion>
      </main>
    </>
  );
}
