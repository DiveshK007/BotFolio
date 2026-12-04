"use client";

import { useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import type { MotionValue } from "framer-motion";
import { RibbonFallback } from "./RibbonFallback";
import type { RibbonFocus } from "./focus";
import { detectWebGL, isLowPower } from "./webgl";

// three.js loads only where a page renders the ribbon.
const RibbonScene = dynamic(() => import("./RibbonScene").then((m) => m.RibbonScene), { ssr: false, loading: () => null });

type Props = {
  variant?: "hero" | "compact";
  className?: string;
  /** 0..1 scroll progress from useScrollProgress, drives the ribbon's scroll bridge */
  progress?: MotionValue<number>;
  /** Strand the composer is about (see assetFocus); the others dim. */
  focus?: RibbonFocus | null;
};

const noopSubscribe = () => () => {};

const BOX = { hero: "h-[min(70vh,640px)] min-h-[320px]", compact: "h-[240px]" } as const;

// Probed once per page: each probe creates a WebGL context, and React re-reads the snapshot on every render.
let sceneOK: boolean | undefined;
const sceneAvailable = () => (sceneOK ??= detectWebGL() && !isLowPower());

// The box is reserved in CSS, so the canvas or the SVG never shifts the layout. The fallback stays until the first WebGL frame is drawn.
export function RibbonHero({ variant = "hero", className, progress, focus }: Props) {
  // Server snapshot is false, so SSR and hydration both render the fallback; the client re-reads the device after hydration.
  const scene = useSyncExternalStore(noopSubscribe, sceneAvailable, () => false);
  const [ready, setReady] = useState(false);

  return (
    <div aria-hidden="true" className={`relative w-full ${BOX[variant]} ${className ?? ""}`.trim()}>
      <RibbonFallback
        className={`absolute inset-0 h-full w-full transition-opacity duration-500 motion-reduce:transition-none ${ready ? "opacity-0" : "opacity-100"}`}
      />
      {scene && (
        <RibbonScene
          variant={variant}
          progress={progress}
          focus={focus}
          onReady={() => setReady(true)}
          className={`absolute inset-0 transition-opacity duration-500 motion-reduce:transition-none ${ready ? "opacity-100" : "opacity-0"}`}
        />
      )}
    </div>
  );
}
