"use client";

import type { RefObject } from "react";
import { useScroll, type MotionValue } from "framer-motion";

// Default: 0 when the section's top enters the viewport bottom, 1 when its bottom leaves the top.
// A section that starts on screen reads about 0.5 with the default, so the hero passes ["start start", "end start"] to start at 0.
export function useScrollProgress(
  ref: RefObject<HTMLElement | null>,
  offset: ["start end" | "start start", "end start" | "end end"] = ["start end", "end start"],
): MotionValue<number> {
  const { scrollYProgress } = useScroll({ target: ref, offset });
  return scrollYProgress;
}
