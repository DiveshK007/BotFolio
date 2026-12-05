import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SENTENCE_MAX } from "@/lib/sentence";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
const { SentenceForm, DEFAULT_NOTES, composer } = await import("./SentenceForm");
const render = (props = {}) => renderToStaticMarkup(createElement(SentenceForm, props));

describe("SentenceForm (server render)", () => {
  it("is one labelled single-line input that submits on Enter, with room to overshoot the cap", () => {
    const html = render();
    const id = html.match(/<input id="([^"]+)"/)?.[1];
    expect(html).toContain(`<label for="${id}"`);
    expect(html).toContain("Describe your bot in one sentence");
    expect(html).toContain('type="text"');
    expect(html).toContain('enterKeyHint="go"');
    expect(html).toContain(`maxLength="${SENTENCE_MAX + 40}"`);
    expect(html).not.toContain("<textarea");
    expect(html.toLowerCase()).toContain("novalidate");
  });

  it("keeps submit off until hydrated, so a native submit never reloads the page and loses the sentence", () => {
    expect(render()).toMatch(/<button type="submit" disabled=""[^>]*>Make my bot<\/button>/);
  });

  it("offers the three SPEC examples as buttons that never submit", () => {
    const html = render();
    expect(html.match(/<button type="button"/g)).toHaveLength(3);
    expect(html).toContain('role="group" aria-label="Examples"');
  });

  it("shows no error or hint before anything is typed", () => {
    const html = render();
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain("aria-invalid");
    expect(html).not.toContain("Now make it yours");
  });

  it("prints the default note, or the lines the page passes", () => {
    expect(render()).toContain(DEFAULT_NOTES[0]);
    const html = render({ notes: ["One.", "Two."] });
    expect(html).toContain("<span>One.</span><span>Two.</span>");
    expect(html).not.toContain(DEFAULT_NOTES[0]);
  });
});

// The handlers the form runs (the component wires React state into these); no DOM needed.
function rig(initial = "", initialError: string | null = null) {
  const st = { text: initial, error: initialError, busy: false };
  const calls: string[] = [];
  const onTextChange = vi.fn((t: string, byUser: boolean) => calls.push(`text:${t}:${byUser}`));
  const onGo = vi.fn((v: string) => calls.push(`go:${v}`));
  const c = composer({
    text: () => st.text,
    error: () => st.error,
    setText: (v) => (st.text = v),
    setError: (e) => (st.error = e),
    setBusy: (b) => (st.busy = b),
    focus: () => calls.push("focus"),
    onTextChange,
    onGo,
    saveDraft: (v) => calls.push(`save:${v}`),
    push: (h) => calls.push(`push:${h}`),
  });
  return { st, calls, c, onTextChange, onGo };
}
const ev = () => ({ preventDefault: vi.fn() });

describe("SentenceForm composer (behaviour)", () => {
  it("an invalid submit shows the error and focuses the box; the pet does not jump and nothing is saved or opened", () => {
    const { st, calls, c, onGo } = rig("hi");
    const e = ev();
    c.submit(e);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(st.error).toBe("Tell us a little about your bot first.");
    expect(st.busy).toBe(false);
    expect(onGo).not.toHaveBeenCalled();
    expect(calls).toEqual(["focus"]);
  });

  it("a valid submit jumps the pet, then saves the draft, then opens /create, with the cleaned sentence", () => {
    const { st, calls, c } = rig("  loves   gold, careful  ");
    c.submit(ev());
    expect(st.error).toBeNull();
    expect(st.busy).toBe(true);
    expect(calls).toEqual(["go:loves gold, careful", "save:loves gold, careful", "push:/create"]);
  });

  it("typing clears a shown error and reports the change as the visitor's own", () => {
    const { st, c, onTextChange } = rig("x", "Tell us a little about your bot first.");
    c.change("buys the dip");
    expect(st.text).toBe("buys the dip");
    expect(st.error).toBeNull();
    expect(onTextChange).toHaveBeenCalledWith("buys the dip", true);
  });

  it("a tapped example fills the box and swaps the pet, but is not counted as typing (no persona_preview)", () => {
    const { st, calls, c, onTextChange } = rig();
    c.fill("Careful like my dad, loves gold");
    expect(st.text).toBe("Careful like my dad, loves gold");
    expect(onTextChange).toHaveBeenCalledWith("Careful like my dad, loves gold", false);
    expect(onTextChange).not.toHaveBeenCalledWith(expect.anything(), true);
    expect(calls.at(-1)).toBe("focus");
  });

  it("restores text typed before hydration first, else the draft, as not-typed; nothing at all when both are empty", () => {
    const a = rig();
    a.c.restore("typed early", "old draft");
    expect(a.st.text).toBe("typed early");
    expect(a.onTextChange).toHaveBeenCalledWith("typed early", false);
    const b = rig();
    b.c.restore("", "old draft");
    expect(b.onTextChange).toHaveBeenCalledWith("old draft", false);
    const n = rig();
    n.c.restore("", "");
    expect(n.onTextChange).not.toHaveBeenCalled();
  });
});
