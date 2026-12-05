import { describe, expect, it } from "vitest";
import { BALL_SVG, BUCKET_SVG, CASTLE_SVG, PROP_DX, PROP_VB, propSvg, RAKE_SVG, TUNNEL_SVG } from "./playground-art";
import { PROPS } from "./playground-logic";

const PAL = ["#FFC93C", "#FF5C7A"];
const all = () => [...PROPS.map(k => propSvg(k, PAL)), BALL_SVG, BUCKET_SVG, TUNNEL_SVG, CASTLE_SVG, RAKE_SVG];

describe("playground props", () => {
  it("are well-formed single svgs with balanced groups", () => {
    for (const s of all()) {
      expect(s.startsWith("<svg ")).toBe(true);
      expect(s.endsWith("</svg>")).toBe(true);
      expect(s.match(/<svg\b/g)).toHaveLength(1);
      expect(s.match(/<g\b/g)?.length ?? 0).toBe(s.match(/<\/g>/g)?.length ?? 0);
    }
  });

  it("use no gradients, no text and no ids (flat lights, many instances per page)", () => {
    for (const s of all()) {
      expect(s).not.toMatch(/Gradient|<text|<foreignObject|<script|\bid="|on[a-z]+=/i);
    }
  });

  it("are pure, have a viewBox and a place on the plank for every kind", () => {
    for (const k of PROPS) {
      expect(propSvg(k, PAL)).toBe(propSvg(k, PAL));
      const [x, y, w, h] = PROP_VB[k];
      expect(propSvg(k, PAL)).toContain(`viewBox="${x} ${y} ${w} ${h}"`);
      expect(Number.isFinite(PROP_DX[k])).toBe(true);
    }
  });

  it("take only palette hex: anything else falls back", () => {
    const evil = propSvg("pennant", ['"/><script>alert(1)</script>', "red"]);
    expect(evil).not.toContain("script");
    expect(propSvg("pennant", PAL)).toContain('fill="#FFC93C"');
  });
});
