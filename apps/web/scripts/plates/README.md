# How-it-works plates

`render.mjs` draws the six plates for the "From one sentence to a record anyone can check" showcase as HTML/SVG, screenshots them in headless Chromium and writes:

- `public/plates/how-1.png` ... `how-6.png`, each exactly 1000x1250 px (4:5). The script asserts the size from each PNG header.
- `public/plates/how-plates.json`: per plate `id`, `file`, `width`, `height`, `step`, `title`, `alt`, `facts` (3 to 5 `{label, value}` rows for the hairline kv list beside the plate) and `ditherSeed`.

```sh
cd apps/web
node --experimental-strip-types scripts/plates/render.mjs
```

Node 22.6+ (type stripping is needed: the script imports `lib/dna.ts` and `lib/sentence.ts`). Node prints a `MODULE_TYPELESS_PACKAGE_JSON` warning for those imports; it is harmless, add `--no-warnings` to hide it.

## Dependencies the repo does not declare

- **playwright-core** is not a project dependency, on purpose. The script tries, in order: `$PW` (absolute path to a `playwright-core` or `playwright` package), the dev machine's npx cache `/home/dj/.npm/_npx/9833c18b2d85bc59/node_modules/playwright-core`, then a globally resolvable `playwright-core` / `playwright`. Its Chromium must be installed (`npx playwright install chromium`).
- **Fonts**: Geist and Geist Mono are read from next/font's output in `.next/static/media` (run `pnpm dev` once so it exists); the script identifies each hashed woff2 by its name table and inlines the largest (latin) file per family as a data URI. Override with `GEIST=/path/Geist.woff2 GEIST_MONO=/path/GeistMono.woff2`. If neither is found it warns and falls back to the system sans/mono.

## Content rules

Every word and number comes from `components/site/HowDrum.tsx` (COPY), `components/site/demos.tsx` (CoachDemo), `lib/sentence.ts`, `lib/site/sample.ts` or `SPEC.md`. Sample values (bot name, rounds, ages, hashes, the bot's reply) carry an `EXAMPLE` tag on the plate. Feed pairs, max ages, contract calls, limit ranges and the Gold feed address are real (SPEC §0.2, §4). When that copy changes, update the plate and its `facts` in `PLATES` together.
