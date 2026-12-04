"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { readDraft, saveDraft } from "@/lib/draft";
import { EXAMPLE_SENTENCES, SENTENCE_MAX, checkSentence, isExampleSentence } from "@/lib/sentence";

/** S1 input (SPEC §2.1 step 1): one sentence + 3 tap-to-fill examples → "Make my bot". */
export function SentenceForm() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const inputId = useId();
  const errorId = useId();

  useEffect(() => {
    // Keep anything typed before hydration; otherwise restore the draft when coming back from S2 to edit.
    setText(inputRef.current?.value || readDraft());
    // Submit stays off until hydrated: a native submit would reload the page and lose the sentence.
    setReady(true);
  }, []);

  function submit(e: { preventDefault(): void }) {
    e.preventDefault();
    const check = checkSentence(text);
    if (!check.ok) {
      setError(check.error);
      inputRef.current?.focus();
      return;
    }
    setError(null);
    setBusy(true);
    saveDraft(check.value);
    router.push("/create");
  }

  // One sentence: Enter submits instead of adding a newline.
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e);
  }

  function fill(example: string) {
    setText(example);
    setError(null);
    inputRef.current?.focus();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
      <label htmlFor={inputId} className="text-sm text-muted-night">
        Describe your bot in one sentence
      </label>
      <textarea
        id={inputId}
        ref={inputRef}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (error) setError(null);
        }}
        onKeyDown={onKeyDown}
        rows={2}
        maxLength={SENTENCE_MAX + 40 /* let them overshoot a bit, then explain */}
        placeholder="Type how your bot should trade"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        enterKeyHint="go"
        autoComplete="off"
        className="w-full resize-none rounded-r2 border border-line-night bg-night px-3.5 py-2.5 text-base leading-snug text-on-night placeholder:text-muted-night focus:border-on-night"
      />
      {error && (
        // --down is too dark on the night band; this is the dark-theme value from DESIGN.md
        <p id={errorId} role="alert" className="text-sm text-[#FF8A73]">
          {error}
        </p>
      )}
      {!error && isExampleSentence(text) && (
        <p aria-live="polite" className="text-sm text-muted">
          Now make it yours: change a word or two, so your bot isn&apos;t a copy.
        </p>
      )}

      {/* One scrolling row on phones keeps "Make my bot" above the fold at 390x844; wraps from md up. */}
      <div role="group" className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 py-1 [mask-image:linear-gradient(to_right,#000_calc(100%-24px),transparent)] md:flex-wrap md:overflow-visible md:[mask-image:none]" aria-label="Examples">
        {EXAMPLE_SENTENCES.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => fill(ex)}
            className="min-h-11 shrink-0 snap-start rounded-r2 border border-line-night px-3 text-left text-sm text-on-night transition-[border-color,background-color] duration-[160ms] hover:border-on-night hover:bg-night-2 active:translate-y-px active:bg-line-night/40"
          >
            {ex}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <p className="text-sm text-muted-night">No seed phrase, no gas. You never pay.</p>
        <button
          type="submit"
          disabled={!ready || busy}
          className="btn font-mono text-[13px] uppercase tracking-[.06em] max-sm:w-full"
        >
          {busy ? "Opening…" : "Make my bot"}
        </button>
      </div>
    </form>
  );
}
