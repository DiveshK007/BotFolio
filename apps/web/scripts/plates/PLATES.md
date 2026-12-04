# Plates: quick reference

Re-render: `cd apps/web && node --experimental-strip-types scripts/plates/render.mjs` (needs playwright-core via `$PW`, see README.md).
Size contract: six PNGs, exactly 1000x1250 px (4:5), paper ground `#F4F4F8`, 2px ink hairlines; manifest `public/plates/how-plates.json`.
1 `how-1.png` One sentence: the composer as a numbered diagram (sentence, three example chips, Make my bot, what the AI returns).
2 `how-2.png` A bot is born: the real pet from `lib/dna.ts` for the example sentence, its traits, both limit sliders, `BotRegistry.createBot`.
3 `how-3.png` Oracle-priced trade: five feeds with EXAMPLE rounds and ages, the ribbon-gradient strand into "Put 40% in Gold".
4 `how-4.png` You coach it: the 21:00 call, the reason chips with "too risky", the bot's EXAMPLE reply, `recordCorrection`.
5 `how-5.png` New version on-chain: diff "max per coin 40% to 25%" (blue = changed value), Approve v2, `commitVersion` call.
6 `how-6.png` Anyone verifies: explorer-style record on mainnet.qie.digital and the three verify steps.
One bright element per plate: the pet (2), the strand (3), blue ink (5). Everything else is ink on paper.
Re-run after pet art or How it works (HowDrum.tsx COPY) copy changes; keep each plate's `facts` in `render.mjs` in step with SPEC.
