"use client";

import { motion } from "framer-motion";
import { DUR, EASE_OUT } from "@/components/motion/tokens";
import { useMotionOK } from "@/components/motion/useMotionOK";

/** One trust factor: a bar that grows from the left the first time it is in view. */
export function FactorBar({ value }: { value: number }) {
  const ok = useMotionOK();
  return (
    <div className="mt-2 h-1 overflow-hidden rounded-r1 bg-surface-2" aria-hidden="true">
      <motion.div
        className="h-full origin-left bg-ink"
        initial={ok ? { scaleX: 0 } : false}
        whileInView={{ scaleX: Math.min(1, Math.max(0, value / 250)) }}
        viewport={{ once: true }}
        transition={{ duration: ok ? DUR.slow : 0, ease: EASE_OUT }}
      />
    </div>
  );
}
