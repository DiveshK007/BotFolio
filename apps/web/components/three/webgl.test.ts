import { afterEach, describe, expect, it, vi } from "vitest";
import { detectWebGL, isLowPower } from "./webgl";

afterEach(() => vi.unstubAllGlobals());

function stubNav(nav: Record<string, unknown>) {
  vi.stubGlobal("navigator", nav);
}

describe("detectWebGL", () => {
  it("is false without a document (SSR)", () => {
    expect(detectWebGL()).toBe(false);
  });

  it("accepts webgl or webgl2, rejects when both are null or throw", () => {
    const docWith = (get: (type: string) => unknown) =>
      vi.stubGlobal("document", { createElement: () => ({ getContext: get }) });
    docWith((t) => (t === "webgl" ? {} : null));
    expect(detectWebGL()).toBe(true);
    docWith(() => null);
    expect(detectWebGL()).toBe(false);
    vi.stubGlobal("document", {
      createElement: () => {
        throw new Error("no canvas");
      },
    });
    expect(detectWebGL()).toBe(false);
  });
});

describe("isLowPower", () => {
  it("is false when the device reports nothing (Safari has no deviceMemory)", () => {
    stubNav({ hardwareConcurrency: 8 });
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    expect(isLowPower()).toBe(false);
  });

  it("flags 2 or fewer cores and 2 GB or less memory", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    stubNav({ hardwareConcurrency: 2 });
    expect(isLowPower()).toBe(true);
    stubNav({ hardwareConcurrency: 8, deviceMemory: 2 });
    expect(isLowPower()).toBe(true);
    stubNav({ hardwareConcurrency: 8, deviceMemory: 8 });
    expect(isLowPower()).toBe(false);
  });

  it("flags a coarse pointer on a small screen", () => {
    stubNav({ hardwareConcurrency: 8 });
    vi.stubGlobal("screen", { width: 390, height: 844 });
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    expect(isLowPower()).toBe(true);
    vi.stubGlobal("screen", { width: 1440, height: 900 });
    expect(isLowPower()).toBe(false);
  });
});
