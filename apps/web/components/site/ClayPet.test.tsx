import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { ClayPet } from "./ClayPet";

it("shows catalogued clay artwork and its version at the requested size before hydration", () => {
  const html = renderToString(<ClayPet bot={{ id: 12, name: "Gold Guru" }} version={2} size={64} />);
  expect(html).toContain('/pets/clay/bot-12--gold-guru.webp');
  expect(html).toContain('width:64px;height:66px');
  expect(html).toContain('>v2</span>');
  expect(html).not.toContain('<svg');
});

it("keeps a DNA-matched SVG while waiting for a private portrait", () => {
  const html = renderToString(<ClayPet seed="private-draft-01" hint="raise a wolf" version={3} />);
  expect(html).toContain('<svg');
  expect(html.match(/data-part="sensor"/g)).toHaveLength(2);
  expect(html).toContain('data-part="evo"');
  expect(html).not.toContain('<img');
});

it("preserves a requested thought or assembly animation even for a known bot", () => {
  const known = { id: 12, name: "Gold Guru" };
  expect(renderToString(<ClayPet bot={known} mood="think" />)).toContain('data-mood="think"');
  expect(renderToString(<ClayPet bot={known} assemble />)).toContain('<svg');
});
