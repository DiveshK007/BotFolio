import type { CSSProperties, ReactNode } from "react";
import s from "./RouteSkeleton.module.css";

/** Loading state for a route: `aria-busy` region with one sr-only label. Not a live region, so it is not announced again and again. */
export function SkeletonRegion({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div aria-busy="true" className={`${s.region} ${className}`}>
      <span className="sr-only">Loading</span>
      {children}
    </div>
  );
}

/** A hairline text bar at a real size, so the page it stands in for does not move when it arrives. */
export function Bar({ w = "100%", h = 14, className = "" }: { w?: string; h?: string | number; className?: string }) {
  const style: CSSProperties = { width: w, height: h };
  return <span aria-hidden="true" className={`${s.bar} ${className}`} style={style} />;
}

/** Same header band as the site pages: grid, hairline rule, the h1 and lede sizes from DESIGN.md. */
export function SkeletonHeader({ wide = false }: { wide?: boolean }) {
  return (
    <header className="grid grid-cols-1 gap-6 border-b border-line py-12 md:grid-cols-12 md:items-end md:py-16">
      <div className={`flex flex-col gap-4 ${wide ? "md:col-span-9" : "md:col-span-8"}`}>
        <Bar w="min(60%, 360px)" h="clamp(32px, 4.6vw, 56px)" />
        <Bar w="min(80%, 520px)" h={18} />
      </div>
    </header>
  );
}

/** Table-like hairline rows. */
export function SkeletonRows({ rows = 6, className = "" }: { rows?: number; className?: string }) {
  return (
    <ul aria-hidden="true" className={`flex flex-col ${className}`}>
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex items-center gap-6 border-b border-line py-4">
          <Bar w="32px" h={14} />
          <Bar w="min(30%, 220px)" h={14} />
          <Bar w="auto" h={14} className="ml-auto flex-1 max-w-[120px]" />
          <Bar w="64px" h={14} />
        </li>
      ))}
    </ul>
  );
}
