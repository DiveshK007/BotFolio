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

// esbuild comes with vitest (through vite), a dev dependency; playwright-core is not a project dependency.
const from = (name, parent) => createRequire(parent).resolve(name);
const esbuild = require(from("esbuild", from("vite", require.resolve("vitest"))));
const PW = [process.env.PW, "/home/dj/.npm/_npx/9833c18b2d85bc59/node_modules/playwright-core", "playwright-core"].filter(Boolean);
const pw = PW.map((p) => { try { return require(p); } catch { return null; } }).find(Boolean);
if (!pw) throw new Error(`playwright-core not found. Set PW=/abs/path/to/node_modules/playwright-core (tried: ${PW.join(", ")})`);

const [{ outputFiles: [renderer] }, { outputFiles: [catalog] }] = await Promise.all([
  esbuild.build({ entryPoints: [join(here, "sprite-entry.ts")], bundle: true, format: "iife", write: false, logLevel: "warning" }),
  esbuild.build({
    stdin: {
      contents: `export { botSeed, dnaTraits } from "./lib/dna";
        export { spriteKey } from "./lib/site/clay";
        export { SAMPLE_BOTS } from "./lib/site/sample";`,
      resolveDir: web,
    },
    bundle: true, format: "esm", platform: "node", write: false, logLevel: "warning",
  }),
]);
const { botSeed, dnaTraits, spriteKey, SAMPLE_BOTS } = await import(`data:text/javascript;base64,${Buffer.from(catalog.contents).toString("base64")}`);
const sprites = [
  { seed: "house-gold", hint: "Gold Guru", filename: "hero-gold", version: 1 },
  { seed: "house-dip", hint: "Dip Doctor", filename: "hero-dip", version: 1 },
  { seed: "botfolio", hint: "botfolio", filename: "hero-mascot", version: 1 },
  { seed: "botfolio", hint: "botfolio mascot", version: 1 },
  ...Object.values(SAMPLE_BOTS).flatMap((bot) => {
    const seed = bot.dnaSeed || botSeed(bot.id);
    const version = bot.id === 12 ? 2 : 1;
    return [bot.name, `${bot.name} ${bot.personaText ?? ""}`.trim()].map((hint) => ({ seed, hint, version }));
  }),
];

const browser = await pw.chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const manifest = {};
const images = new Map();
const looks = new Map();
try {
  const page = await browser.newPage();
  await page.setContent("<!doctype html><body></body>");
  await page.addScriptTag({ content: renderer.text });
  for (const { seed, hint, version, filename } of sprites) {
    const key = spriteKey(seed, hint);
    // Name-only and name-with-persona callers share an image when both hints resolve to the same appearance.
    const look = JSON.stringify([seed, dnaTraits(seed, hint, version)]);
    let file = looks.get(look);
    if (!file) {
      file = `${filename ?? key}.webp`;
      const url = await page.evaluate(([s, h, n, v]) => window.renderPet(s, h, n, v), [seed, hint, 480, version]);
      if (!url.startsWith("data:image/webp")) throw new Error(`no WebP for ${seed}`);
      images.set(file, Buffer.from(url.split(",")[1], "base64"));
      looks.set(look, file);
    }
    manifest[key] = `/pets/clay/${file}`;
  }
} finally {
  await browser.close();
}

const dir = join(web, "public/pets/clay");
mkdirSync(dir, { recursive: true });
for (const [file, bytes] of images) {
  writeFileSync(join(dir, file), bytes);
  console.log(`wrote public/pets/clay/${file}`);
}
writeFileSync(join(web, "lib/site/clay-sprites.json"), JSON.stringify(manifest, null, 2) + "\n");
