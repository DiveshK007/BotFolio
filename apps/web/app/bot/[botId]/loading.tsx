import { AppHeader } from "@/components/AppHeader";
import { Bar, SkeletonRegion } from "@/components/site/RouteSkeleton";

/** Bot page: name and mark, then the chart block beside the record column, at the page's 1280 px container. */
export default function Loading() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-(--page-max) px-(--pad) pb-16 pt-6">
        <SkeletonRegion className="flex flex-col gap-8">
          <div className="flex items-center gap-4">
            <Bar w="56px" h={56} className="rounded-full" />
            <div className="flex flex-col gap-3">
              <Bar w="min(240px, 60vw)" h={28} />
              <Bar w="min(160px, 50vw)" h={14} />
            </div>
          </div>
          <div className="grid gap-6 min-[980px]:grid-cols-[2fr_1fr]">
            <Bar h={360} className="rounded-r2" />
            <Bar h={360} className="rounded-r2" />
          </div>
        </SkeletonRegion>
      </main>
    </>
  );
}
