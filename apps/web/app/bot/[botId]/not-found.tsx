import { AppHeader } from "@/components/AppHeader";
import { EmptyState } from "@/components/ui/EmptyState";

export default function BotNotFound() {
  return (
    <>
      <AppHeader />
      <main>
        <EmptyState heading="h1" title="No bot with that id" action={{ href: "/create", label: "Make my bot" }} link={{ href: "/leaderboards", label: "See the leaderboards" }}>
          <p>It may not exist yet, or the link has a typo. Bot ids are numbers, like /bot/12.</p>
        </EmptyState>
      </main>
    </>
  );
}
