import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Arena, type Racer } from "./arcade";

const racer = (id: number, ret: number, isHouse = false): Racer => ({ id, name: `Bot ${id}`, ret, vol: 1, isHouse, lines: ["up", "down"] });

// #147: screen readers ignore aria-label on a plain span (axe aria-prohibited-attr), so the crown is an image.
it("gives the top human bot's crown an image role so its label is read", () => {
  const html = renderToStaticMarkup(
    createElement(Arena, { initial: [racer(1, 9, true), racer(2, 3), racer(3, 1)], btcSeries: [], btcRound: "1", status: "live" }),
  );
  expect(html).toContain('<span class="crown" role="img" aria-label="Top human-raised bot">');
  expect(html.match(/class="crown"/g)).toHaveLength(1); // only the best human bot, never the house bot
});

const bots: Racer[] = [
  { id: 3, name: "Sim Bot", ret: 4.2, vol: 0.55, lines: ["BTC is moving. So am I.", "Chased it. It ran the other way."] },
  { id: 7, name: "Dave", ret: -12.4, vol: 0.9, lines: ["Bought the top like it was on sale.", "Bought the top like it was on sale."] },
  { id: 1, name: "Calm", ret: 1.85, vol: 0.12, lines: ["Rebalanced. Boring. Correct.", "Rebalanced. Boring. Correct."] },
];

it("example mode: labelled EXAMPLE, ranked, with the call button and simulation note", () => {
  const html = renderToStaticMarkup(createElement(Arena, { initial: bots, btcSeries: [], btcRound: "1", status: "example" }));
  expect(html).toContain("EXAMPLE SIMULATION");
  expect(html).toContain("Example: moves simulated");
  expect(html).toContain("Moves are simulated until the app is live.");
  expect(html).toContain("Run a call now");
  expect(html.indexOf("Sim Bot")).toBeLessThan(html.indexOf("Calm"));
  expect(html.indexOf("Calm")).toBeLessThan(html.indexOf("Dave"));
  expect(html).toContain('aria-label="Season return by bot, ranked"');
  expect(html).toMatch(/ghost/); // the previous-level marker exists in example mode (live mode must not have it)
});

it("live mode: no history, no calls, no example copy, no bubble text from the example lines", () => {
  const html = renderToStaticMarkup(createElement(Arena, { initial: bots, btcSeries: [1, 2, 3], btcRound: "1", status: "live" }));
  expect(html).toContain("LIVE · CURRENT RETURNS");
  expect(html).toContain("Current return only, no history yet");
  expect(html).not.toMatch(/example/i);
  expect(html).not.toMatch(/ghost/i); // no previous-level marker: live mode has no history
  expect(html).not.toContain(" pts"); // no call moves anywhere
  expect(html).not.toContain("Run a call now");
  expect(html).not.toContain("BTC is moving");
});

it("renders the same markup twice (server and client agree on the first render)", () => {
  const props = { initial: bots, btcSeries: [], btcRound: "1", status: "example" as const };
  expect(renderToStaticMarkup(createElement(Arena, props))).toBe(renderToStaticMarkup(createElement(Arena, props)));
});

it("keeps the banned words out of both modes", () => {
  for (const status of ["example", "live"] as const) {
    const html = renderToStaticMarkup(createElement(Arena, { initial: bots, btcSeries: [], btcRound: "1", status }));
    expect(html).not.toMatch(/\b(trustless|decentrali[sz]ed|bet|odds|jackpot|prize|stake|win big)\b/i);
  }
});

it("example footer describes the vertical axis (above = up), never the old horizontal one", () => {
  const html = renderToStaticMarkup(createElement(Arena, { initial: bots, btcSeries: [], btcRound: "1", status: "example" }));
  expect(html).not.toContain("Right of it");
  expect(html).toContain("Above it = up this season.");
});

it("crowns the same human bot the ranking shows first when returns tie", () => {
  const tie = (id: string): Racer => ({ id, name: `Tie ${id}`, ret: 2, vol: 0, lines: ["x", "x"] });
  const html = renderToStaticMarkup(createElement(Arena, { initial: [tie("b"), tie("a")], btcSeries: [], btcRound: "1", status: "live" }));
  const crown = html.indexOf('class="crown"');
  expect(html.indexOf("Tie a")).toBeLessThan(crown);
  expect(crown).toBeLessThan(html.indexOf("Tie b"));
});

it("live with nothing loaded: no LIVE badge and no settled claim, only the note", () => {
  const note = "The race cannot load right now.";
  const html = renderToStaticMarkup(createElement(Arena, { initial: [], btcSeries: [], btcRound: "1", status: "live", note }));
  expect(html).not.toContain("LIVE");
  expect(html).not.toContain("settled against");
  expect(html).toContain(note);
});

it("keeps the call button focusable while a call runs (aria-disabled, not disabled)", () => {
  const html = renderToStaticMarkup(createElement(Arena, { initial: bots, btcSeries: [], btcRound: "1", status: "example" }));
  expect(html).toMatch(/<button[^>]*aria-disabled="false"[^>]*>Run a call now/);
  expect(html).not.toMatch(/<button[^>]*\sdisabled=""[^>]*>Run a call now/);
});
