import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { nextTheme, ThemeToggle } from "./ThemeToggle";

describe("ThemeToggle", () => {
  it("flips between light and dark", () => {
    expect(nextTheme("light")).toBe("dark");
    expect(nextTheme("dark")).toBe("light");
  });

  it("server-renders a labelled button and the 16-step wipe", () => {
    const html = renderToStaticMarkup(createElement(ThemeToggle));
    expect(html).toContain('aria-label="Switch to dark theme"');
    expect(html).toContain("steps(16,end)");
    expect(html).toContain("::view-transition-new(root)");
  });
});
