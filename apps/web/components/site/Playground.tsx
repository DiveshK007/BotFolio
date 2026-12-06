"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useIsoLayoutEffect, useMotionOK } from "@/components/motion/useMotionOK";
import { sceneAvailable } from "@/components/three/webgl";
import type { DnaMood } from "@/lib/dna";
import { claySprite } from "@/lib/site/clay";
import { short } from "@/lib/site/format";
import { DnaBot } from "./DnaBot";
import { arenaIdentity, FLAT, offScale, ptsText, signText, yPct } from "./playground-logic";
import { rankRows, usdAt } from "./runner-chart-logic";
import type { ArenaScene } from "./arena-scene";
import styles from "./Playground.module.css";

export interface PlaygroundRow {
  id: string; name: string; personaText?: string; dnaSeed?: string | null; isHouse?: boolean; you?: boolean; owner?: string;
  ret: number; mood: DnaMood; thinking: boolean; bubble: string | null; move: number | null; crown: boolean;
}

const AXIS: [number, string][] = [[15, "+15%"], [0, "$100k"], [-15, "−15%"]];

function PetImage({ row, size, mood = "smile" }: { row: PlaygroundRow; size: number; mood?: DnaMood }) {
  const { seed, hint } = arenaIdentity(row);
  const sprite = claySprite(seed, hint);
  return sprite ? <Image src={sprite} width={size} height={size} alt="" /> : <DnaBot seed={seed} hint={hint} size={size} mood={mood} />;
}

function RankRow({ row, example, rank }: { row: PlaygroundRow; example: boolean; rank: number }) {
  const [last, setLast] = useState<{ text: string; move: number | null } | null>(null);
  if (row.bubble && (row.bubble !== last?.text || row.move !== last.move)) setLast({ text: row.bubble, move: row.move });
  const said = row.bubble ? { text: row.bubble, move: row.move } : last;
  const direction = row.ret > 0 ? "up" : row.ret < 0 ? "down" : "flat";
  return (
    <li className={styles.row} data-yours={row.you || undefined}>
      <span className={styles.rank} aria-hidden="true">{rank}</span>
      <span className={styles.avatar} aria-hidden="true"><PetImage row={row} size={34} /></span>
      <div className={styles.identity}>
        <b>{row.name}{row.crown && <span className="crown" role="img" aria-label="Top human-raised bot"><i /></span>}</b>
        <span className={styles.meta}>{row.isHouse ? "HOUSE" : row.you ? "YOURS" : row.owner && short(row.owner)}</span>
      </div>
      <div className={styles.amount}>
        <b data-direction={direction} aria-hidden="true">{signText(row.ret)}</b>
        <span aria-hidden="true">{usdAt(row.ret)}</span>
        <span className={styles.sr}>{row.ret === 0 ? "0.00" : `${direction} ${Math.abs(row.ret).toFixed(2)}`} percent, {usdAt(row.ret)}</span>
      </div>
      {example && (
        <p className={styles.said} aria-hidden={!(row.thinking || said) || undefined}>
          {row.thinking ? <><span aria-hidden="true">Thinking…</span><span className={styles.sr}>thinking</span></>
            : said ? <>{said.text}{said.move !== null && <span className={styles.sr}> {ptsText(said.move).replace("pts", "points")}</span>}</>
            : null}
        </p>
      )}
    </li>
  );
}

function Column({ row, example, poke }: { row: PlaygroundRow; example: boolean; poke: () => void }) {
  const off = offScale(row.ret);
  const move = example ? row.move : null;
  const response = move === null ? undefined : move > FLAT ? "up" : move < -FLAT ? "down" : undefined;
  return (
    <div className={styles.column}>
      {example && <i className={styles.ghost} hidden={move === null} style={{ top: `${yPct(row.ret - (move ?? 0))}%` }} />}
      <div className={styles.pedestal} style={{ "--top": `${yPct(row.ret).toFixed(2)}%` } as CSSProperties}>
        <i className={styles.pillar} />
        <span className={styles.petSlot} data-pet-slot="" onPointerDown={poke}>
          <span className={styles.fallback} data-response={response}><PetImage row={row} size={120} mood={row.mood} /></span>
          {example && (row.thinking
            ? <span className={styles.bubble} data-thinking=""><i /><i /><i /></span>
            : move !== null && <span className={styles.bubble} data-direction={response}>{ptsText(move)}</span>)}
        </span>
      </div>
      <span className={styles.score} data-direction={row.ret > 0 ? "up" : row.ret < 0 ? "down" : undefined} title={off ? `${row.name}, beyond ${off === "up" ? "+15%" : "−15%"}` : row.name}>
        <b>{signText(row.ret)}{off && <small>{off === "up" ? "▴" : "▾"}</small>}</b>
        <span className={styles.scoreName}>{row.name}</span>
      </span>
    </div>
  );
}

export function Playground({ rows, mode, announce = "", summary = "", foot }: { rows: PlaygroundRow[]; mode: "example" | "live"; announce?: string; summary?: string; foot?: ReactNode }) {
  const example = mode === "example";
  const motionOK = useMotionOK();
  const [order] = useState(() => rankRows(rows).map(row => row.id));
  const ranked = useMemo(() => rankRows(rows), [rows]);
  const columns = useMemo(() => {
    const byId = new Map(rows.map(row => [row.id, row]));
    return [...order.flatMap(id => byId.get(id) ?? []), ...rows.filter(row => !order.includes(row.id))];
  }, [order, rows]);
  const stage = useRef<HTMLDivElement>(null);
  const plot = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const scene = useRef<ArenaScene | null>(null);
  const latest = useRef({ columns, example, motionOK });
  useIsoLayoutEffect(() => {
    latest.current = { columns, example, motionOK };
    scene.current?.update(columns, example, motionOK);
  }, [columns, example, motionOK]);

  useEffect(() => {
    const host = stage.current, area = plot.current, target = canvas.current;
    if (!host || !area || !target) return;
    let visible = typeof IntersectionObserver === "undefined", stopped = false, attempted = false;
    const sync = () => {
      const active = visible && !document.hidden;
      host.toggleAttribute("data-paused", !active);
      scene.current?.setVisible(active);
      if (!active || attempted || !sceneAvailable()) return;
      attempted = true;
      void import("./arena-scene").then(({ mountArena }) => {
        if (stopped) return;
        if (!visible || document.hidden) {
          attempted = false;
          return;
        }
        const { columns, example, motionOK } = latest.current;
        scene.current = mountArena(host, area, target, columns, example, motionOK);
        scene.current.setVisible(true);
      }).catch(() => { host.removeAttribute("data-rendered"); });
    };
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer?.observe(host);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      stopped = true;
      observer?.disconnect();
      document.removeEventListener("visibilitychange", sync);
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  return (
    <div className={styles.board}>
      <div className={styles.stage} aria-hidden="true" data-mode={mode} ref={stage}>
        <div className={styles.canvas} ref={canvas} />
        <div className={styles.plot} ref={plot}>
          {AXIS.map(([value, text]) => (
            <div key={value} className={styles.tick} data-start={value === 0 || undefined} style={{ top: `${yPct(value)}%` }}>
              <span>{text}</span>
            </div>
          ))}
          <div className={styles.columns} style={{ "--columns": columns.length } as CSSProperties}>
            {columns.map(row => <Column key={row.id} row={row} example={example} poke={() => scene.current?.poke(row.id)} />)}
          </div>
        </div>
      </div>
      {foot && <div className={styles.foot}>{foot}</div>}
      <div className={styles.side}>
        <div className={styles.listHead}>
          <h4>Standings</h4>
          <span>{example ? "Season return" : "Current return only, no history yet"}</span>
        </div>
        <ol className={styles.list} role="list" aria-label="Season return by bot, ranked">
          {ranked.map((row, index) => <RankRow key={row.id} row={row} example={example} rank={index + 1} />)}
        </ol>
        {example && summary && <p className={styles.note}>{summary}</p>}
      </div>
      <div className={styles.sr} role="status" aria-live="polite" aria-atomic="true">{announce}</div>
    </div>
  );
}
