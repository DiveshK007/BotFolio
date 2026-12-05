import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Playground, type PlaygroundRow } from "./Playground";

const row = (over: Partial<PlaygroundRow> & { id: string; name: string }): PlaygroundRow => ({
  ret: 0, mood: "smile", thinking: false, bubble: null, move: null, crown: false, ...over,
});
const render = (rows: PlaygroundRow[], mode: "example" | "live" = "live", extra: { announce?: string; summary?: string } = {}) =>
  renderToStaticMarkup(createElement(Playground, { rows, mode, ...extra }));
const at = (html: string, text: string) => html.indexOf(text);

/** True when the element starting at `pos` sits inside an aria-hidden="true" element (tag-stack walk of SSR markup). */
function hiddenAt(html: string, pos: number): boolean {
  const stack: boolean[] = [];
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g)) {
    if ((m.index ?? 0) >= pos) break;
    if (m[1]) stack.pop();
    else if (!m[4] && !/^(br|img|input|hr|meta|link|circle|path|rect|line|ellipse|polyline|stop)$/i.test(m[2])) stack.push(/aria-hidden="true"/.test(m[3]));
  }
  return stack.includes(true);
}
const listOf = (html: string) => html.slice(at(html, "<ol"), at(html, "</ol>"));

const FIVE = [
  row({ id: "3", name: "Momentum Max", ret: 4.2, isHouse: true }),
  row({ id: "12", name: "Gold Guru", ret: 3.42, owner: "0x5eed00000000000000000000000000000000012", crown: true }),
  row({ id: "1", name: "Steady Sam", ret: 1.85, isHouse: true }),
  row({ id: "7", name: "AlphaWolf", ret: -12.4, you: true, mood: "sad" }),
];

describe("Playground (server render)", () => {
  it("renders one ranked list item per bot", () => {
    const html = render([row({ id: "1", name: "Bot One", ret: 1 }), row({ id: "2", name: "Bot Two", ret: 5 }), row({ id: "3", name: "Bot Three", ret: -2 })]);
    const list = listOf(html);
    expect(list.match(/<li\b/g)).toHaveLength(3);
    expect(at(list, "Bot Two")).toBeLessThan(at(list, "Bot One"));
    expect(at(list, "Bot One")).toBeLessThan(at(list, "Bot Three"));
    expect(html).toContain('aria-label="Season return by bot, ranked"');
    expect(hiddenAt(html, at(html, "<ol"))).toBe(false);
    expect(html).toMatch(/<ol [^>]*role="list"/); // WebKit drops the list role from a list-style:none list
  });

  it("gives screen readers the signed return and shows the dollar value", () => {
    const html = render([row({ id: "1", name: "Bot One", ret: 4.2 }), row({ id: "2", name: "Bot Two", ret: -12.4 })]);
    expect(html).toContain("up 4.20 percent, $104,200");
    expect(html).toContain("down 12.40 percent, $87,600");
    expect(html).toContain("$104,200");
    expect(html).toContain("+4.20%");
    expect(html).toContain("−12.40%");
  });

  it("tags house bots, the viewer's bot and short owners", () => {
    const html = render(FIVE);
    expect(listOf(html)).toContain(">HOUSE<");
    expect(listOf(html)).toContain(">YOURS<");
    expect(listOf(html)).toContain("0x5eed…0012");
  });

  it("puts the crown once, in the list, readable; the stage is aria-hidden", () => {
    const html = render(FIVE);
    expect(html).toContain('<span class="crown" role="img" aria-label="Top human-raised bot">');
    expect(html.match(/class="crown"/g)).toHaveLength(1);
    expect(hiddenAt(html, at(html, 'class="crown"'))).toBe(false);
    expect(html).toMatch(/<div class="[^"]*stage[^"]*" aria-hidden="true"/);
  });

  it("keeps every bot name out of every <svg>", () => {
    const html = render([...FIVE, row({ id: "9", name: "Evil <b>x</b>", ret: 2 })], "example");
    for (const svg of html.match(/<svg[\s\S]*?<\/svg>/g) ?? []) {
      for (const r of [...FIVE, { name: "Evil" }]) expect(svg).not.toContain(r.name);
    }
    expect(html).not.toContain("<b>x</b>");
  });

  it("places each ledge at its clamped return and shows the real value with the off-scale cue", () => {
    const html = render([row({ id: "1", name: "Rocket", ret: 18.2 }), row({ id: "2", name: "Calm", ret: 1.85 }), row({ id: "3", name: "Sunk", ret: -16 })]);
    expect(html).toMatch(/--r:15\.00;--ra:15\.00/);
    expect(html).toMatch(/--r:1\.85;--ra:1\.85/);
    expect(html).toMatch(/--r:-15\.00;--ra:15\.00/);
    expect(html).toContain("+18.20%");
    expect(html).toContain("beyond +15%");
    expect(html).toContain("beyond −15%");
  });

  it("starts deep losers asleep (eyes shut, z's) and the rest standing", () => {
    const html = render(FIVE);
    expect(html.match(/data-sleep="1"/g)).toHaveLength(1);
    // Sleep follows the mood too: a deep loser that is not sad stands.
    expect(render([row({ id: "7", name: "AlphaWolf", ret: -12.4, mood: "proud" })])).not.toContain('data-sleep="1"');
    expect(html).toContain('data-j="rig" transform="translate(0 0.00)"'); // a standing pet
  });

  it("shows the call bubble text and the thinking state in the list for screen readers", () => {
    const html = render([
      row({ id: "1", name: "A", ret: 2, thinking: true }),
      row({ id: "2", name: "B", ret: 1, bubble: "Holding. Patience is a strategy.", move: -0.31 }),
    ], "example");
    expect(hiddenAt(html, at(html, ">thinking<"))).toBe(false);
    expect(hiddenAt(html, at(html, "Holding. Patience is a strategy."))).toBe(false);
    expect(html).toContain("−0.31 points");
  });

  it("example mode reserves each row's reason line before any call (no layout shift on phone); live mode does not", () => {
    const html = render(FIVE, "example");
    expect(listOf(html).match(/aria-hidden="true">No call yet</g)).toHaveLength(FIVE.length);
    expect(render(FIVE, "live")).not.toContain("No call yet");
  });

  it("example mode labels the simulation and shows the summary after a call", () => {
    expect(render(FIVE, "example")).toContain("Example: moves simulated");
    expect(render(FIVE, "example")).toContain("Moves are simulated until the app is live.");
    const sum = "Call 1: 2 up, 1 down, 1 flat. Biggest move: AlphaWolf, +1.55 pts.";
    expect(render(FIVE, "example", { summary: sum })).toContain(sum);
  });

  it("live mode: no example copy, no ghost ledges, no summary, current returns only", () => {
    const html = render(FIVE, "live", { summary: "Call 1: should not show" });
    expect(html).not.toMatch(/example/i);
    expect(html).not.toMatch(/ghost/i);
    expect(html).not.toContain("Call 1");
    expect(html).toContain("Current return only, no history yet");
  });

  it("carries the announcement in one polite live region", () => {
    const html = render(FIVE, "example", { announce: "Bots are thinking." });
    expect(html).toContain('role="status" aria-live="polite" aria-atomic="true">Bots are thinking.<');
  });

  it("renders the same markup twice and has no banned copy", () => {
    expect(render(FIVE, "example")).toBe(render(FIVE, "example"));
    for (const m of ["example", "live"] as const) expect(render(FIVE, m)).not.toMatch(/\b(trustless|decentrali[sz]ed|bet|odds|jackpot|prize|stake|win big)\b/i);
  });

  it("gives every SVG id a unique value", () => {
    const html = render([...FIVE, row({ id: "8", name: "Six", ret: 0.5 })], "example");
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
