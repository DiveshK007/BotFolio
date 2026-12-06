"use client";

import { useEffect, useRef, type RefObject } from "react";
import { whenPreloaderDone } from "@/components/motion/SplitReveal";
import { createHeadlineStage, type HeadlineStage, type LiveMode } from "./stage/headlineStage";

type Props = {
  titleRef: RefObject<HTMLHeadingElement | null>;
  seesawRef: RefObject<HTMLElement | null>;
  visitorRef: RefObject<HTMLElement | null>;
  text: string;
  goTick: number;
  mode: LiveMode;
  onReady: (ready: boolean) => void;
  className?: string;
};

export function HeroStage({ titleRef, seesawRef, visitorRef, text, goTick, mode, onReady, className }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HeadlineStage | null>(null);
  const init = useRef({ mode, onReady });

  useEffect(() => {
    const host = hostRef.current, title = titleRef.current, seesaw = seesawRef.current, visitor = visitorRef.current;
    if (!host || !title || !seesaw || !visitor) return;
    let stage: HeadlineStage;
    try {
      stage = createHeadlineStage({
        host,
        title,
        seesaw,
        visitor,
        mode: init.current.mode,
        onReady: (ready) => init.current.onReady(ready),
      });
    } catch {
      return; // The labelled still remains in place if renderer creation fails.
    }
    stageRef.current = stage;
    const stopWait = whenPreloaderDone(stage.start);
    return () => {
      stopWait();
      stage.dispose();
      stageRef.current = null;
    };
  }, [titleRef, seesawRef, visitorRef]);

  useEffect(() => { init.current.onReady = onReady; }, [onReady]);
  useEffect(() => { stageRef.current?.setText(text); }, [text]);
  useEffect(() => { if (goTick) stageRef.current?.go(); }, [goTick]);
  useEffect(() => { stageRef.current?.setMode(mode); }, [mode]);

  return <div ref={hostRef} className={className} aria-hidden="true" />;
}
