import { AppHeader } from "@/components/AppHeader";

/** Website pages: the one site nav, with the current page marked. */
export function SiteHeader({ current }: { current?: string }) {
  return <AppHeader current={current} />;
}
