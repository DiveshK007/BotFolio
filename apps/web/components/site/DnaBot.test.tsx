import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DnaBot } from "./DnaBot";

const html = (props: Parameters<typeof DnaBot>[0]) => renderToString(createElement(DnaBot, props));

describe("DnaBot markup", () => {
  it("is decorative, sized, and carries its own blink period", () => {
    const out = html({ seed: "bot-7", size: 88 });
    expect(out).toContain('aria-hidden="true"');
    expect(out).toMatch(/width:88px;height:91px;--ph:[4-6]\.\d\ds/);
    expect(out).toContain('class="bothead "');
  });
  it("renders the same markup twice (hydration safe) and starts paused: no data-live, no assemble before mount", () => {
    const a = html({ seed: "bot-7", mood: "think", assemble: true });
    expect(a).toBe(html({ seed: "bot-7", mood: "think", assemble: true }));
    expect(a).not.toContain("data-live");
    expect(a).not.toContain("assemble");
    expect(a).toContain('data-mood="think"');
  });
  it("is still by default and only idles (breathe, sway, blink) when asked", () => {
    expect(html({ seed: "bot-7" })).not.toContain("data-idle");
    expect(html({ seed: "bot-7", idle: true })).toContain('data-idle="1"');
    expect(html({ seed: "bot-7", hop: 3 })).not.toContain("data-idle");
  });
  it("gives two bots with the same seed different ids", () => {
    const out = renderToString(createElement("div", null, createElement(DnaBot, { seed: "bot-7" }), createElement(DnaBot, { seed: "bot-7" })));
    const ids = [...out.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    expect(ids.length).toBeGreaterThan(8);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
