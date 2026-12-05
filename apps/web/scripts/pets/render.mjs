// Renders clay pet sprites (the hero stage's 3D pets, pre-rendered) to public/pets/clay/<key>.webp and writes
// lib/site/clay-sprites.json. The site shows a sprite wherever a bot's look is known at build time (the EXAMPLE bots)
// and falls back to the SVG pet for every other bot.
//
//   cd apps/web && node scripts/pets/render.mjs
//   PW=/path/to/node_modules/playwright-core node scripts/pets/render.mjs
//
// Re-run after the pet art in components/three/stage changes, or when SPRITES below changes.
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const web = resolve(here, "../..");
const require = createRequire(import.meta.url);

/** Each sprite is keyed by the same seed and hint DnaBot uses (`bot-<id>` and the bot's name), so its look matches. */
const SPRITES = [{ seed: "bot-12", hint: "Gold Guru", px: 480 }];
// Same as spriteKey in lib/site/clay.ts (its test checks every key written here).
const spriteKey = (seed, hint) => `${seed}--${hint.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

// esbuild comes with vitest (through vite), a dev dependency; playwright-core is not a project dependency.
const from = (name, parent) => createRequire(parent).resolve(name);
const esbuild = require(from("esbuild", from("vite", require.resolve("vitest"))));
const PW = [process.env.PW, "/home/dj/.npm/_npx/9833c18b2d85bc59/node_modules/playwright-core", "playwright-core"].filter(Boolean);
const pw = PW.map((p) => { try { return require(p); } catch { return null; } }).find(Boolean);
if (!pw) throw new Error(`playwright-core not found. Set PW=/abs/path/to/node_modules/playwright-core (tried: ${PW.join(", ")})`);

const { outputFiles } = await esbuild.build({ entryPoints: [join(here, "sprite-entry.ts")], bundle: true, format: "iife", write: false, logLevel: "warning" });
const browser = await pw.chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const manifest = {};
try {
  const page = await browser.newPage();
  await page.setContent("<!doctype html><body></body>");
  await page.addScriptTag({ content: outputFiles[0].text });
  const dir = join(web, "public/pets/clay");
  mkdirSync(dir, { recursive: true });
  for (const { seed, hint, px } of SPRITES) {
    const url = await page.evaluate(([s, h, n]) => window.renderPet(s, h, n), [seed, hint, px]);
    if (!url.startsWith("data:image/webp")) throw new Error(`no WebP for ${seed}`);
    const key = spriteKey(seed, hint);
    writeFileSync(join(dir, `${key}.webp`), Buffer.from(url.split(",")[1], "base64"));
    manifest[key] = `/pets/clay/${key}.webp`;
    console.log(`wrote public/pets/clay/${key}.webp`);
  }
} finally {
  await browser.close();
}
writeFileSync(join(web, "lib/site/clay-sprites.json"), JSON.stringify(manifest, null, 2) + "\n");
