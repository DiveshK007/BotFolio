import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
// The stage is client-only (ssr:false). On the server it must render nothing at all.
vi.mock("next/dynamic", () => ({ default: () => () => null }));

const { Hero } = await import("./Hero");
const html = renderToStaticMarkup(createElement(Hero));

describe("Hero (server render)", () => {
  it("renders the headline, the lede and the oracle wording", () => {
    expect(html).toMatch(/<h1[^>]*aria-label="Raise an AI trader in one sentence\."[^>]*>.*Raise an .*AI.*trader.*one sentence\..*<\/h1>/);
    expect(html).toContain("<strong>$100,000 of play money</strong>, zero real money at risk");
    expect(html).toContain("settled against QIE&#x27;s official mainnet oracle");
    expect(html).not.toMatch(/trustless|decentrali[sz]ed/i);
  });

  it("renders the composer usable without JS: labelled input, the button inside the pill, three example chips, both lines", () => {
    expect(html).toMatch(/<section[^>]*aria-label="Make your bot"[^>]*id="make-bot"/);
    const id = html.match(/<input id="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`<label for="${id}"`);
    expect(html).toContain('placeholder="Type how your bot should trade"');
    expect(html).toMatch(/<button type="submit" disabled=""[^>]*>Make my bot<\/button>/); // enabled after hydration
    expect(html.match(/<button type="button"/g)).toHaveLength(3);
    for (const ex of ["Careful like my dad, loves gold", "YOLO Bitcoin maxi, never sells", "Buys dips on SOL and XRP, sells fast on the way up"]) expect(html).toContain(ex);
    expect(html).toContain("No seed phrase, no gas. You never pay.");
    expect(html).toContain("4 calls a day: 09:00, 13:00, 17:00 and 21:00 IST");
  });

  it("renders the aria-hidden clay fallback without a canvas on the server", () => {
    expect(html).not.toContain("<canvas");
    expect(html).toMatch(/<span class="[^"]*seesawDock[^"]*" aria-hidden="true">.*stillSeesaw/);
    expect(html).toMatch(/<span class="[^"]*preview[^"]*" aria-hidden="true">.*stillVisitor/);
  });

  it("gives the pet's line a polite live region with the greeting", () => {
    expect(html).toContain('<p class="sr-only" role="status" aria-live="polite">Hi. I watch the prices for you.</p>');
  });

  it("labels the house pets as an example", () => {
    expect(html).toMatch(/<div[^>]*data-pixel-park[^>]*aria-hidden="true"/);
    expect(html).toContain('<span class="badge example">Example</span> House bots at play');
  });

  it("holds the copy for the entrance only when JS runs (noscript shows it)", () => {
    expect(html).toMatch(/<h1[^>]* data-reveal="pending"/);
    expect(html).toMatch(/<div class="[^"]*under[^"]*" data-reveal="pending">/);
    expect(html).toContain("<noscript>");
  });
});
