import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import SPRITES from "./clay-sprites.json";
import { claySprite, spriteKey } from "./clay";

describe("clay sprites", () => {
  it("finds the example spotlight bot by the seed and name DnaBot uses", () => {
    expect(claySprite("bot-12", "Gold Guru")).toBe("/pets/clay/bot-12--gold-guru.webp");
    expect(claySprite("bot-12", " gold guru ")).toBe("/pets/clay/bot-12--gold-guru.webp");
    expect(claySprite("bot-12", "Gold Guru Careful like my dad, loves gold")).toBe(claySprite("bot-12", "Gold Guru"));
    expect(claySprite("bot-99", "Gold Guru")).toBeUndefined(); // any other bot keeps the SVG pet
  });

  it("lists only files that exist, under keys spriteKey can produce", () => {
    for (const [key, url] of Object.entries(SPRITES)) {
      expect(url).toMatch(/^\/pets\/clay\/[a-z0-9-]+\.webp$/);
      expect(existsSync(join(process.cwd(), "public", url))).toBe(true);
      const [seed, hint] = key.split("--");
      expect(spriteKey(seed, hint)).toBe(key);
    }
  });
});
