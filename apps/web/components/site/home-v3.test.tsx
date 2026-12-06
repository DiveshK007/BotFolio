import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { DailyCall } from "./home-v3";

it("keeps both Daily Call picks disabled while the feed loads", () => {
  const html = renderToStaticMarkup(createElement(DailyCall));
  expect(html).toContain("Reading QIE");
  expect(html.match(/<button [^>]*disabled=""[^>]*>/g)).toHaveLength(2);
});
