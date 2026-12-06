# Motion kit

Rules: DESIGN.md "Motion". One job per library: framer-motion for state, anime.js for choreography, three.js only in `components/three`. Every export honours `useMotionOK()` (OS reduce, `data-motion="reduce"`).

- `tokens.ts`: `EASE_OUT`, `EASE_IN_OUT` (bezier arrays for framer; CSS strings too), `DUR` in seconds (fast/base/slow/hero). anime.js takes ms, so multiply by 1000.
- `useMotionOK()`: false when motion is reduced. True on the server and first render, so markup never depends on it.
- `useIsoLayoutEffect`: layout effect on the client, plain effect on the server. Use it to hide before the first paint.
- `SplitReveal`: `as`, `children`, `className`, `stagger` (ms), `delay` (ms), `by` `line|word`, `on` `mount|view`. Headline line reveal. SSR text stays visible.
- `CountUp`: `to`, `from`, `duration` (ms), `decimals`, `prefix`, `suffix`, `className`. Count-up for stats. Shows the final value without JS. `formatCountValue` is the pure formatter.
- `DrawPath`: `<svg>` wrapper (SVG props, `duration`, `delay` in ms). Draws the stroke on first view. Use for sparklines and charts.
- `Scramble`: `children` (short label), `className`. Hover or focus scramble, 420 ms. Screen readers hear the real label only.
- `useScrollProgress(ref, offset?)`: framer `scrollYProgress` (0..1) for a section. Feeds the ribbon's `progress` prop. The default reads about 0.5 for a section already on screen; the hero passes `["start start", "end start"]` so it starts at 0.
