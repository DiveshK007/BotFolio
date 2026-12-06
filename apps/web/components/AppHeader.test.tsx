import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AppHeader } from "./AppHeader";

const render = (props: { current?: string; tone?: "light" | "night" }) => renderToStaticMarkup(createElement(AppHeader, props));

describe("AppHeader", () => {
  it("renders the six links, marks only the current one, and keeps My bot and Play money", () => {
    const html = render({ current: "/proof" });
    for (const label of ["Arena", "Leaderboards", "Bot Dex", "Proof", "For judges", "Developers", "My bot", "Play money"]) expect(html).toContain(label);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-current="page"[^>]*>(?:<span[^>]*><\/span>)?<span[^>]*>Proof</);
  });

  it("has the command-key button and the theme toggle", () => {
    const html = render({ current: "/proof" });
    expect(html).toContain('aria-label="Open command menu"');
    expect(html).toContain('aria-keyshortcuts="Control+K Meta+K"');
    expect(html).not.toMatch(/Ctrl K|⌘K/);
    expect(html).toContain('aria-label="Switch to dark theme"');
  });

  it("looks the same on every page: the paper hero has no night tone", () => {
    expect(render({ current: "/", tone: "night" })).not.toContain("data-dark");
    expect(render({ current: "/", tone: "night" })).toBe(render({ current: "/" }));
  });
});
