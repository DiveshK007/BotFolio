"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useIsoLayoutEffect } from "@/components/motion/useMotionOK";
import { readDraft, saveDraft } from "@/lib/draft";
import { EXAMPLE_SENTENCES, SENTENCE_MAX, checkSentence, isExampleSentence } from "@/lib/sentence";
import s from "./SentenceForm.module.css";

export const DEFAULT_NOTES = ["No seed phrase, no gas. You never pay."] as const;

// Phones show these so the three examples fit on one line; a tap still fills the whole SPEC sentence. Only one label is
// displayed at a time, so the button's accessible name is always the text on screen.
const SHORT: Record<(typeof EXAMPLE_SENTENCES)[number], string> = {
  "Careful like my dad, loves gold": "Loves gold",
  "YOLO Bitcoin maxi, never sells": "YOLO Bitcoin",
  "Buys dips on SOL and XRP, sells fast on the way up": "Buys the dips",
};

type Props = {
  /** Every change to the sentence. `byUser` is false for a draft restored on load and for a tapped example. */
  onTextChange?: (text: string, byUser: boolean) => void;
  /** A valid sentence was submitted, just before the page moves on to /create. */
  onGo?: (sentence: string) => void;
  /** The small mono lines under the examples. */
  notes?: readonly string[];
};

type Deps = {
  text: () => string;
  error: () => string | null;
  setText: (v: string) => void;
  setError: (e: string | null) => void;
  setBusy: (b: boolean) => void;
  /** `atStart`: put the caret before the first letter (a filled example), so a phone shows the start, not "areful like…". */
  focus: (atStart?: boolean) => void;
  onTextChange?: Props["onTextChange"];
  onGo?: Props["onGo"];
  saveDraft: (s: string) => void;
  push: (href: string) => void;
};

/** The composer's rules, kept apart from React so they are unit-tested (SentenceForm.test.tsx). */
export function composer(d: Deps) {
  return {
    /** On hydration: keep anything typed before it, else the saved draft. Not the visitor typing, so `byUser` is false. */
    restore(typed: string, draft: string) {
      const restored = typed || draft;
      d.setText(restored);
      if (restored) d.onTextChange?.(restored, false);
    },
    change(next: string) {
      d.setText(next);
      if (d.error()) d.setError(null);
      d.onTextChange?.(next, true);
    },
    /** A tapped example: the pet still swaps, but it is not the visitor's own sentence (persona_preview stays untracked). */
    fill(example: string) {
      d.setText(example);
      if (d.error()) d.setError(null);
      d.onTextChange?.(example, false);
      d.focus(true);
    },
    submit(e: { preventDefault(): void }) {
      e.preventDefault();
      const check = checkSentence(d.text());
      if (!check.ok) {
        d.setError(check.error);
        d.focus();
        return;
      }
      d.setError(null);
      d.setBusy(true);
      d.onGo?.(check.value);
      d.saveDraft(check.value);
      d.push("/create");
    },
  };
}

/** S1 input (SPEC §2.1 step 1): one sentence in a pill with "Make my bot" inside it, plus 3 tap-to-fill examples. */
export function SentenceForm({ onTextChange, onGo, notes = DEFAULT_NOTES }: Props) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const errorId = useId();
  const notify = useRef(onTextChange);
  useEffect(() => {
    notify.current = onTextChange;
  });
  // Bumped by a tapped example; runs once the new value is in the box. Focusing before that commit lets the browser put
  // the caret after the last letter and scroll the start of the sentence out of a narrow (phone) field.
  const [filled, setFilled] = useState(0);
  useIsoLayoutEffect(() => {
    const el = inputRef.current;
    if (!filled || !el) return;
    el.focus();
    el.setSelectionRange(0, 0);
    el.scrollLeft = 0;
  }, [filled]);

  // Built per call, inside handlers and the effect only (never during render), so the refs are read at event time.
  const deps: Deps = {
    text: () => text,
    error: () => error,
    setText,
    setError,
    setBusy,
    focus: (atStart) => {
      if (atStart) setFilled((n) => n + 1);
      else inputRef.current?.focus();
    },
    onTextChange: (t, byUser) => notify.current?.(t, byUser),
    onGo,
    saveDraft,
    push: (href) => router.push(href),
  };
  const run = () => composer(deps);

  useEffect(() => {
    // Keep anything typed before hydration; otherwise restore the draft when coming back from S2 to edit.
    run().restore(inputRef.current?.value ?? "", readDraft());
    // Submit stays off until hydrated: a native submit would reload the page and lose the sentence.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a one-off hydration flag (the rule loses track once restore() is a call)
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on hydration
  }, []);

  const hint = !error && isExampleSentence(text);

  return (
    <form onSubmit={(e) => run().submit(e)} className={s.form} noValidate>
      <label htmlFor={inputId} className={s.sr}>
        Describe your bot in one sentence
      </label>
      {/* One line: Enter submits the form natively (IME composition never submits). */}
      <div className={s.field} data-invalid={error ? "true" : undefined}>
        <input
          id={inputId}
          ref={inputRef}
          type="text"
          value={text}
          onChange={(e) => run().change(e.target.value)}
          maxLength={SENTENCE_MAX + 40 /* let them overshoot a bit, then explain */}
          placeholder="Type how your bot should trade"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          enterKeyHint="go"
          autoComplete="off"
          spellCheck={false}
          className={s.input}
        />
        <button type="submit" disabled={!ready || busy} className={s.go}>
          {busy ? "Opening…" : "Make my bot"}
        </button>
      </div>
      {error && (
        <p id={errorId} role="alert" className={s.error}>
          {error}
        </p>
      )}

      <div role="group" aria-label="Examples" className={s.chips}>
        {EXAMPLE_SENTENCES.map((ex) => (
          <button key={ex} type="button" onClick={() => run().fill(ex)} className={s.chip}>
            <span className={s.long}>{ex}</span>
            <span className={s.short}>{SHORT[ex]}</span>
          </button>
        ))}
      </div>

      {/* The hint shares one grid cell with the notes and covers them while it shows, so nothing on the page moves. */}
      <div className={s.foot}>
        <p className={s.fine} data-covered={hint ? "true" : undefined}>
          {notes.map((n) => (
            <span key={n}>{n}</span>
          ))}
        </p>
        {hint && (
          <p aria-live="polite" className={s.hint}>
            Now make it yours: change a word or two, so your bot isn&apos;t a copy.
          </p>
        )}
      </div>
    </form>
  );
}
