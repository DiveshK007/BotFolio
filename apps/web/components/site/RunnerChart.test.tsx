import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RunnerLanes, type RunnerRow } from "./RunnerChart";
import { feetY, laneMax } from "./runner-chart-logic";

const row = (over: Partial<RunnerRow> & { id: string; name: string }): RunnerRow => ({
  ret: 0, path: null, mood: "smile", thinking: false, bubble: null, crown: false, ...over,
});
const at = (html: string, text: string) => html.indexOf(text);

/** True when the element starting at `pos` sits inside an aria-hidden="true" element (tag-stack walk of SSR markup). */
function hiddenAt(html: string, pos: number): boolean {
  const stack: boolean[] = [];
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g)) {
    if ((m.index ?? 0) >= pos) break;
    if (m[1]) stack.pop();
    else if (!m[4] && !/^(br|img|input|hr|meta|link)$/i.test(m[2])) stack.push(/aria-hidden="true"/.test(m[3]));
  }
  return stack.includes(true);
}

describe("RunnerLanes (server render)", () => {
  it("renders one list item per bot, ranked by return", () => {
    const html = renderToStaticMarkup(createElement(RunnerLanes, {
      mode: "live",
      rows: [row({ id: "1", name: "Bot One", ret: 1 }), row({ id: "2", name: "Bot Two", ret: 5 }), row({ id: "3", name: "Bot Three", ret: -2 })],
    }));
    expect(html.match(/<li\b/g)).toHaveLength(3);
    expect(at(html, "Bot Two")).toBeLessThan(at(html, "Bot One"));
    expect(at(html, "Bot One")).toBeLessThan(at(html, "Bot Three"));
    expect(html).toContain('aria-label="Season return by bot, ranked"');
  });

  it("gives screen readers the signed return and the dollar value", () => {
    const html = renderToStaticMarkup(createElement(RunnerLanes, { mode: "live", rows: [row({ id: "1", name: "Bot One", ret: 4.2 })] }));
    expect(html).toContain("up 4.20 percent");
    expect(html).toContain("$104,200");
    expect(html).toContain("+4.20%");
  });

  it("tags the house bot and the viewer's bot", () => {
    const html = renderToStaticMarkup(createElement(RunnerLanes, {
      mode: "live",
      rows: [row({ id: "1", name: "House", isHouse: true, ret: 2 }), row({ id: "2", name: "Mine", you: true, ret: 1 })],
    }));
    expect(html).toContain(">HOUSE<");
    expect(html).toContain(">YOURS<");
  });

  it("example mode draws the simulated history as one path that ends under the pet", () => {
    const html = renderToStaticMarkup(createElement(RunnerLanes, {
      mode: "example",
      rows: [row({ id: "3", name: "Sim Bot", ret: 4.2, path: [0, 2, 4.2] })],
    }));
    expect(html).toContain("Example: history simulated");
    expect(html).toContain(`L720.0 ${feetY(4.2, laneMax(4.2, [0, 2, 4.2])).toFixed(1)}`);
    expect(html).toContain(">+5%<"); // labelled gridlines so the per-lane scale reads
    expect(html).toContain(">−5%<");
    expect(html).toContain("Line = return since season start");
  });

  it("live mode draws no history path and no example copy", () => {
    const html = renderToStaticMarkup(createElement(RunnerLanes, {
      mode: "live",
      rows: [row({ id: "3", name: "Live Bot", ret: 4.2, path: null, bubble: "BTC is moving. So am I." })],
    }));
    expect(html).not.toMatch(/<path d="M0\.0 /);
    expect(html).not.toMatch(/example/i);
    expect(html).toContain("Current return only, no history yet");
    expect(html).toContain('class="');
  });

  it("renders the pets standing and only the first client pose (no JS needed)", () => {
    const html = renderToStaticMarkup(createElement(RunnerLanes, { mode: "live", rows: [row({ id: "5", name: "Still", ret: 0 })] }));
    expect(html).toContain('data-j="rig" transform="translate(0 0.00)"');
    expect(html).toContain("<svg");
  });

  it("renders the call bubble text, the thinking state and the top crown once", () => {
    const html = renderToStaticMarkup(createElement(RunnerLanes, {
      mode: "example",
      rows: [
        row({ id: "1", name: "A", ret: 2, path: [0, 2], thinking: true }),
        row({ id: "2", name: "B", ret: 1, path: [0, 1], bubble: "Holding. Patience is a strategy.", crown: true }),
      ],
    }));
    expect(html).toContain("thinking");
    expect(html).toContain("Holding. Patience is a strategy.");
    expect(html).toContain('<span class="crown" role="img" aria-label="Top human-raised bot">');
    expect(html.match(/class="crown"/g)).toHaveLength(1);
    expect(hiddenAt(html, at(html, 'class="crown"'))).toBe(false); // #147: the label must reach screen readers
  });

  it("exposes each bot's call bubble and thinking state to screen readers", () => {
    const html = renderToStaticMarkup(createElement(RunnerLanes, {
      mode: "example",
      rows: [row({ id: "1", name: "A", ret: 2, path: [0, 2], thinking: true }), row({ id: "2", name: "B", ret: 1, path: [0, 1], bubble: "Rebalanced." })],
    }));
    expect(hiddenAt(html, at(html, "Rebalanced."))).toBe(false);
    expect(hiddenAt(html, at(html, ">thinking<"))).toBe(false);
  });

  it("live mode tells apart returns beyond the example domain (+18 vs +42)", () => {
    const html = renderToStaticMarkup(createElement(RunnerLanes, {
      mode: "live", rows: [row({ id: "1", name: "A", ret: 18 }), row({ id: "2", name: "B", ret: 42 })],
    }));
    const tops = [...html.matchAll(/translate\(0\.00%, ([\d.-]+)px\)/g)].map(m => m[1]);
    expect(tops).toHaveLength(2);
    expect(tops[0]).not.toBe(tops[1]);
    expect(html).toContain(">+10%<"); // each lane labels its own scale: ±22% for +18, ±50% for +42
    expect(html).toContain(">+25%<");
  });

  it("has no banned copy", () => {
    const html = renderToStaticMarkup(createElement(RunnerLanes, { mode: "example", rows: [row({ id: "1", name: "A", ret: 1, path: [0, 1] })] }));
    expect(html).not.toMatch(/\b(trustless|decentrali[sz]ed|bet|odds|jackpot|prize|stake)\b/i);
  });
});
