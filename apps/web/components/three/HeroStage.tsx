"use client";

import { useEffect, useRef, type RefObject } from "react";
import { whenPreloaderDone } from "@/components/motion/SplitReveal";
import { createStage, type LiveMode, type Stage } from "./stage/createStage";

type Props = {
  /** The box the stage is framed into. */
  slotRef: RefObject<HTMLElement | null>;
  /** The speech bubble the stage moves over your pet's head (the page owns its text and live region). */
  bubbleRef: RefObject<HTMLElement | null>;
  /** The sentence in the composer: your pet is rebuilt from it after a pause. */
  text: string;
  /** Bumped on every valid submit: your pet jumps. */
  goTick: number;
  /** live, or still under reduced motion (from stageMode). */
  mode: LiveMode;
  /** true: a frame is drawn and the poster can fade out. false: the GL context was lost, so the poster comes back. */
  onReady: (ready: boolean) => void;
  className?: string;
};

const isDark = () => document.documentElement.dataset.theme === "dark";

/**
 * The hero's pet playground (the site's single WebGL moment). Loaded with next/dynamic (ssr:false) only when the device
 * can run it; until its first frame the server-rendered poster shows. All three.js lives in ./stage.
 */
export function HeroStage({ slotRef, bubbleRef, text, goTick, mode, onReady, className }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Stage | null>(null);
  // Read once at mount; later changes go through the effects below.
  const init = useRef({ mode, onReady });
  const lastText = useRef(text);

  useEffect(() => {
    const host = hostRef.current, slot = slotRef.current;
    if (!host || !slot) return;
    const html = document.documentElement;
    // The house pets' entrance plays only behind the first-visit preloader. Otherwise the poster is already on screen
    // with every pet in place, and the canvas cross-fades over the same pose.
    const entrance = html.dataset.preload === "on" && !html.dataset.preloadLift;
    let stage: Stage;
    try {
      stage = createStage({ host, slot, bubble: bubbleRef.current, dark: isDark(), mode: init.current.mode, entrance, onReady: (r) => init.current.onReady(r) });
    } catch {
      return; // no usable WebGL after all: the poster stays
    }
    stageRef.current = stage;
    const stopWait = entrance ? whenPreloaderDone(() => stage.enter()) : () => {};
    const mo = new MutationObserver(() => stage.setTheme(isDark()));
    mo.observe(html, { attributes: true, attributeFilter: ["data-theme"] });
    if (lastText.current) stage.setText(lastText.current); // a draft restored before the stage loaded
    return () => {
      stopWait();
      mo.disconnect();
      stage.dispose();
      stageRef.current = null;
    };
  }, [slotRef, bubbleRef]);

  useEffect(() => {
    init.current.onReady = onReady;
  }, [onReady]);

  useEffect(() => {
    if (text === lastText.current) return;
    lastText.current = text;
    stageRef.current?.setText(text);
  }, [text]);

  useEffect(() => {
    if (goTick) stageRef.current?.go();
  }, [goTick]);

  useEffect(() => {
    stageRef.current?.setMode(mode);
  }, [mode]);

  return <div ref={hostRef} className={className} aria-hidden="true" />;
}
