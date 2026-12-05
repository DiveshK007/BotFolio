import { AppHeader } from "@/components/AppHeader";
import { EmptyState } from "@/components/ui/EmptyState";

/** Unknown URLs. Rendered inside the root layout, so the nav and play-money footer stay. */
export default function NotFound() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-(--page-max) px-(--pad) pb-16 pt-6">
        <EmptyState heading="h1" title="Page not found" action={{ href: "/", label: "Go home" }} link={{ href: "/leaderboards", label: "See the leaderboards" }}>
          <p>Check the link, or go to the home page.</p>
        </EmptyState>
      </main>
    </>
  );
}
