"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { watchPortrait } from "@/components/three/portrait-queue";
import { dnaTraits } from "@/lib/dna";
import { claySprite } from "@/lib/site/clay";
import { DnaBot, dnaBotIdentity, type DnaBotProps } from "./DnaBot";
import styles from "./ClayPet.module.css";

/** Still clay artwork, with DnaBot for the initial view and for directed character animation. */
export function ClayPet(props: DnaBotProps) {
  const { mood = "smile", size = 40, version = 1 } = props;
  const { seed, hint } = dnaBotIdentity(props.bot, props.seed, props.hint);
  const proud = mood === "proud";
  const expressive = props.assemble || props.hop !== undefined || (mood !== "smile" && !proud);
  const ref = useRef<HTMLSpanElement>(null);
  const [portrait, setPortrait] = useState<{ identity: string; url: string }>();
  const [broken, setBroken] = useState<string>();
  const identity = JSON.stringify([dnaTraits(seed, hint, version), proud, size]);
  const known = claySprite(seed, hint);
  const catalogued = known !== broken ? known : undefined;

  useEffect(() => {
    if (expressive || catalogued || !ref.current) return;
    return watchPortrait(ref.current, { seed, hint, version, proud }, size, (url) => setPortrait({ identity, url }));
  }, [expressive, catalogued, seed, hint, version, proud, size, identity]);

  if (expressive) return <DnaBot {...props} />;

  const source = catalogued ?? (portrait?.identity === identity ? portrait.url : undefined);
  const url = source !== broken ? source : undefined;
  const height = Math.round(size * 1.033);
  return (
    <span ref={ref} className={`${styles.frame}${url ? " bothead" : ""}${props.className ? ` ${props.className}` : ""}`}
      style={{ width: size, height }} aria-hidden="true" data-idle={props.idle ? "true" : undefined}>
      {url ? (
        <>
          <Image src={url} alt="" unoptimized width={size} height={height} className={styles.portrait} onError={() => setBroken(url)} />
          {version >= 2 && <span className={styles.version}>{`v${version}`}</span>}
        </>
      ) : <DnaBot {...props} className={undefined} />}
    </span>
  );
}
