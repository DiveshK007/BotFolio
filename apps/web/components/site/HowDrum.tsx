"use client";
/**
 * Home page "How it works": six steps, modelled on the owner's portfolio "Selected work" index (src/components/Work.jsx).
 * Desktop with motion: a pinned stage steps through the plates as the page scrolls (facts left, a three.js drum of
 * plates centre, the index list right). Without WebGL or on a weak device the same stage uses a DOM deck. Narrow or
 * short screens, reduced motion, data saver and no-JS get stacked cards, which are also the server markup.
 */
import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useMotionOK } from "@/components/motion/useMotionOK";
import { sceneAvailable } from "@/components/three/webgl";
import type { PlateDeck } from "@/components/three/PlateDeck";
import manifest from "@/public/plates/how-plates.json";
import css from "./HowDrum.module.css";
import {
  activeIndex,
  clamp,
  damp,
  drumPose,
  flatPose,
  lerp,
  listItemLook,
  listOffset,
  pad2,
  pickVariant,
  progressAt,
  type Spring,
  springStep,
  STEP_VH,
} from "./how-drum-logic";

// One-line summaries: a lead and the detail. Plate titles, alt text and facts come from the manifest
// (scripts/plates/render.mjs); keep both in step with SPEC when the copy changes.
const COPY: Record<number, { lead: string; desc: string }> = {
  1: { lead: "You type one line.", desc: "The AI turns it into a bot with a name, a personality, rules in plain words and two limits you can drag." },
  2: { lead: "One passkey tap.", desc: "A wallet is created quietly and the bot is registered on QIE. No seed phrase, no network prompt, and you never pay gas." },
  3: { lead: "Four times a day the bot decides.", desc: "The contract reads QIE's oracle itself, so the price on the record is the oracle's, not ours." },
  4: { lead: "Tap “bad call” and pick a reason.", desc: "Too risky, too timid, wrong coin, sold too early. Each correction is a small tx you sign." },
  5: { lead: "At season close the bot proposes v2.", desc: "Every change is tied to your feedback. You approve, and its config hash is committed on QIE." },
  6: { lead: "Anyone can check the record.", desc: "Every card links to the tx and the oracle round behind it. The public API and MCP server let other apps and agents check it too." },
};
const STEPS = manifest.map((m) => ({ ...m, ...COPY[m.step] }));
type Step = (typeof STEPS)[number];
const N = STEPS.length;

const WIDE = "(min-width: 1024px) and (min-height: 620px)";
const noop = () => () => {};
const subscribeWide = (cb: () => void) => {
  const mq = matchMedia(WIDE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const saveData = () => !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
const headerH = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 104;

export function HowDrum() {
  // Server and hydration snapshots are false, so both render the cards; the client picks its variant right after.
  const wide = useSyncExternalStore(subscribeWide, () => matchMedia(WIDE).matches, () => false);
  const webgl = useSyncExternalStore(noop, sceneAvailable, () => false);
  const lite = useSyncExternalStore(noop, saveData, () => false);
  const motionOK = useMotionOK();
  const [glFailed, setGlFailed] = useState(false);
  const variant = pickVariant({ wide, motionOK, saveData: lite, webgl: webgl && !glFailed });

  return (
    <section className="band alt" id="how" aria-labelledby="howH">
      <div className="wrap">
        <div className="section-head">
          <div>
            <h2 id="howH">From one sentence to a record anyone can check</h2>
            <p className="lede">Six steps, from the line you type to a record anyone can open on QIE.</p>
          </div>
        </div>
        {variant === "cards" ? <Cards /> : <Stage key={variant} gl={variant === "drum"} onGLFail={() => setGlFailed(true)} />}
      </div>
    </section>
  );
}

// Contract calls (SeasonLedger.recordCorrection) may wrap after a dot, never mid-word.
const breakAtDots = (v: string) => v.split(/(?<=\.)(?=[A-Za-z])/).map((part, i) => (i ? [<wbr key={i} />, part] : part));

function Facts({ s }: { s: Step }) {
  return (
    <dl className={css.facts}>
      {s.facts.map((f) => (
        <div key={f.label} className={css.fact}>
          <dt>{f.label}</dt>
          <dd>{breakAtDots(f.value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Cards() {
  return (
    <ol className={css.cards}>
      {STEPS.map((s) => (
        <li key={s.id} id={`how-${s.step}`} className={css.card}>
          <Image className={css.cardPlate} src={s.file} alt={s.alt} width={s.width} height={s.height} sizes="(min-width: 768px) 40vw, 100vw" />
          <div className={css.cardBody}>
            <h3 className={css.cardTitle}>
              <span className={css.num}>{pad2(s.step)}</span>
              {s.title}
            </h3>
            <p className={css.lead}>{s.lead}</p>
            <p className={css.desc}>{s.desc}</p>
            <Facts s={s} />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Digits on reels: each column rolls to its value. */
function Rolling({ value }: { value: string }) {
  return (
    <span className={css.rolling} aria-hidden="true">
      {value.split("").map((d, i) => (
        <span key={i} className={css.reel}>
          <span className={css.strip} style={{ transform: `translateY(${-Number(d) * 10}%)` }}>
            {"0123456789".split("").map((n) => (
              <span key={n}>{n}</span>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}

// Images for the GL deck, shared across re-mounts so a second pass costs no download.
let images: HTMLImageElement[] | null = null;
const loadImages = () =>
  (images ??= STEPS.map((s) => {
    const img = new window.Image();
    img.decoding = "async";
    img.src = s.file;
    return img;
  }));
let printed = false;
let hashLanded = false;

// Pinned stage: the runway scrolls one step per 0.72 viewport heights while the stage stays put.
function Stage({ gl, onGLFail }: { gl: boolean; onGLFail: () => void }) {
  const runway = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const deckCol = useRef<HTMLDivElement>(null);
  const deckBox = useRef<HTMLDivElement>(null);
  const plates = useRef<(HTMLDivElement | null)[]>([]);
  const listBox = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const links = useRef<(HTMLAnchorElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  const onFail = useRef(onGLFail);
  useEffect(() => {
    onFail.current = onGLFail;
  }, [onGLFail]);

  useEffect(() => {
    const el = runway.current!;
    const st = stage.current!;
    let disposed = false;
    let p = 0;
    const spring: Spring = { x: 0, v: 0 };
    const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
    let bow = 0;
    let ly = 0;
    let lastY = window.scrollY;
    let last = 0;
    let raf = 0;
    let visible = false;
    let hh = headerH();
    let deck: PlateDeck | null = null;
    let mod: typeof import("@/components/three/PlateDeck") | null = null;

    const update = () => {
      p = progressAt(el.getBoundingClientRect().top, hh, window.innerHeight * STEP_VH, N);
      const a = activeIndex(p, N);
      if (a !== activeRef.current) {
        activeRef.current = a;
        setActive(a);
      }
    };

    const frame = (t: number) => {
      raf = 0;
      const dt = Math.min(0.05, last ? (t - last) / 1000 : 1 / 60);
      last = t;
      // Scroll speed in px per 60 Hz frame (Lenis-smoothed when it is mounted), as the bow of the sheets.
      const y = window.scrollY;
      const vel = dt > 0 ? ((y - lastY) / dt) * (1 / 60) : 0;
      lastY = y;
      bow = lerp(bow, clamp(vel * 2.2, -42, 42), damp(9, dt));
      if (Math.abs(bow) < 0.05) bow = 0;
      let busy = !springStep(spring, p, dt);
      const ps = spring.x;
      tilt.x = lerp(tilt.x, tilt.tx, damp(5, dt));
      tilt.y = lerp(tilt.y, tilt.ty, damp(5, dt));
      busy ||= Math.abs(tilt.x - tilt.tx) > 1e-4 || Math.abs(tilt.y - tilt.ty) > 1e-4 || bow !== 0;

      if (deck) {
        const H = deckBox.current!.offsetHeight;
        busy = deck.draw(STEPS.map((_, i) => drumPose(i, ps, H, tilt, bow)), activeRef.current, dt) || busy;
      } else {
        const vh = window.innerHeight;
        plates.current.forEach((node, i) => {
          if (!node) return;
          const f = flatPose(i, ps, N, vh);
          node.style.transform = `translate3d(${f.tx.toFixed(1)}px,${f.ty.toFixed(1)}px,0) rotate(${f.rot.toFixed(2)}deg) scale(${f.scale.toFixed(4)})`;
          node.style.zIndex = String(f.z);
          node.style.opacity = f.alpha.toFixed(3);
        });
      }

      // The list eases toward the active name; each name fades and shrinks with its distance from the deck position.
      const items = list.current ? (Array.from(list.current.children) as HTMLElement[]) : [];
      if (items.length && listBox.current) {
        const target = listOffset(items.map((li) => li.offsetTop + li.offsetHeight / 2), p, listBox.current.clientHeight);
        ly = lerp(ly, target, damp(10, dt));
        if (Math.abs(ly - target) < 0.1) ly = target;
        else busy = true;
        list.current!.style.transform = `translate3d(0,${ly.toFixed(1)}px,0)`;
        items.forEach((li, i) => {
          const look = listItemLook(i, ps);
          li.style.setProperty("--o", look.opacity.toFixed(3));
          li.style.setProperty("--s", look.scale.toFixed(4));
        });
      }
      // Sleep when nothing moves; scroll, pointer, resize and texture loads wake the loop.
      if (busy && visible && !document.hidden) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    const kick = () => {
      if (!raf && visible && !disposed && !document.hidden) raf = requestAnimationFrame(frame);
    };

    const mount = () => {
      if (!gl || deck || !mod || !visible || !deckCol.current || !deckBox.current) return;
      deck = mod.createPlateDeck(deckCol.current, deckBox.current, loadImages().map((img, i) => ({ img, seed: STEPS[i].ditherSeed })), {
        printed,
        onChange: kick,
        onLost: () => {
          unmount();
          onFail.current();
        },
      });
      if (!deck) onFail.current();
      else {
        printed = true;
        deckCol.current.dataset.gl = "on";
        kick();
      }
    };
    const unmount = () => {
      deck?.dispose();
      deck = null;
      if (deckCol.current) delete deckCol.current.dataset.gl;
    };

    const onScroll = () => {
      update();
      kick();
    };
    const onResize = () => {
      hh = headerH();
      update();
      kick();
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = st.getBoundingClientRect();
      tilt.tx = ((e.clientX - r.left) / r.width - 0.5) * 0.16;
      tilt.ty = ((e.clientY - r.top) / r.height - 0.5) * 0.1;
      kick();
    };
    const onLeave = () => {
      tilt.tx = 0;
      tilt.ty = 0;
      kick();
    };
    const onVis = () => kick();

    // The canvas lives only while the stage is (nearly) on screen; leaving it frees the context and textures.
    const io = new IntersectionObserver(
      ([e]) => {
        visible = !!e?.isIntersecting;
        if (visible) {
          update();
          mount();
          kick();
        } else {
          cancelAnimationFrame(raf);
          raf = 0;
          last = 0;
          unmount();
        }
      },
      { rootMargin: "10% 0px" },
    );
    io.observe(st);
    // Within 1.5 viewports: fetch three and the six plates, so the first frame is ready on arrival.
    const near = gl
      ? new IntersectionObserver(
          ([e]) => {
            if (!e?.isIntersecting) return;
            near?.disconnect();
            loadImages();
            import("@/components/three/PlateDeck")
              .then((m) => {
                if (disposed) return;
                mod = m;
                mount();
              })
              .catch(() => !disposed && onFail.current());
          },
          { rootMargin: "150% 0px" },
        )
      : null;
    near?.observe(el);

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    st.addEventListener("pointermove", onMove);
    st.addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", onVis);
    // A hard load of /#how-N landed on the cards, which this swap removes: land on the same step here, once per page.
    const hash = location.hash.slice(1);
    if (!hashLanded && /^how-\d$/.test(hash)) {
      hashLanded = true;
      document.getElementById(hash)?.scrollIntoView();
    }
    update();
    spring.x = p;

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      near?.disconnect();
      unmount();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      st.removeEventListener("pointermove", onMove);
      st.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [gl]);

  const s = STEPS[active];
  return (
    <div ref={runway} className={css.runway} style={{ "--steps": N - 1 } as React.CSSProperties}>
      {/* Anchor for each step: #how-N scrolls the runway to it (Lenis or the browser), then focus returns to its link. */}
      {STEPS.map((st, i) => (
        <span
          key={st.id}
          id={`how-${st.step}`}
          className={css.mark}
          style={{ top: `calc(${i} * ${STEP_VH * 100}vh)` }}
          tabIndex={-1}
          onFocus={() => links.current[i]?.focus({ preventScroll: true })}
        />
      ))}
      <div ref={stage} className={css.stage}>
        <div className={css.detail} key={s.id}>
          <p className={css.lead}>{s.lead}</p>
          <p className={css.desc}>{s.desc}</p>
          <Facts s={s} />
        </div>

        <div ref={deckCol} className={css.deckCol} data-cursor="Scroll">
          <div ref={deckBox} className={`${css.deck} ${gl ? css.deckGL : ""}`} role="img" aria-label={s.alt}>
            {!gl &&
              STEPS.map((st, i) => (
                <div key={st.id} ref={(n) => void (plates.current[i] = n)} className={css.plate} aria-hidden="true">
                  <Image src={st.file} alt="" width={st.width} height={st.height} sizes="(min-width: 1024px) 34vw, 100vw" />
                </div>
              ))}
          </div>
        </div>

        <div className={css.side}>
          <div ref={listBox} className={css.listBox}>
            <ol ref={list} className={css.list}>
              {STEPS.map((st, i) => (
                <li key={st.id} className={i === active ? css.on : undefined}>
                  <a ref={(n) => void (links.current[i] = n)} href={`#how-${st.step}`} aria-current={i === active ? "step" : undefined}>
                    <span className={css.num}>{pad2(st.step)}</span>
                    <span className={css.name}>{st.title}</span>
                  </a>
                </li>
              ))}
            </ol>
          </div>
          <p className={css.counter}>
            <span className="sr-only" aria-live="polite">{`Step ${active + 1} of ${N}: ${s.title}`}</span>
            <Rolling value={pad2(active + 1)} />
            <span className={css.total} aria-hidden="true">
              /{pad2(N)}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
