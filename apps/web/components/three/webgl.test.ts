import { afterEach, describe, expect, it, vi } from "vitest";
import { detectWebGL, isLowPower, isPhone } from "./webgl";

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

  it("runs phones live: a coarse pointer on a small screen is not low power", () => {
    stubNav({ hardwareConcurrency: 4 }); // what Safari reports on every iPhone
    vi.stubGlobal("screen", { width: 390, height: 844 });
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    expect(isLowPower()).toBe(false);
    expect(isPhone()).toBe(true);
    vi.stubGlobal("screen", { width: 1440, height: 900 });
    expect(isPhone()).toBe(false);
  });

  it("respects Save-Data", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    stubNav({ hardwareConcurrency: 8, connection: { saveData: true } });
    expect(isLowPower()).toBe(true);
    stubNav({ hardwareConcurrency: 8, connection: { saveData: false } });
    expect(isLowPower()).toBe(false);
  });
});

describe("sceneAvailable (what Hero passes to stageMode)", () => {
  const load = async () => {
    vi.resetModules(); // the probe is memoised per page
    return (await import("./webgl")).sceneAvailable;
  };
  const gl = () => vi.stubGlobal("document", { createElement: () => ({ getContext: (t: string) => (t === "webgl2" ? {} : null) }) });

  it("runs the scene with WebGL on a capable device, phones included", async () => {
    gl();
    stubNav({ hardwareConcurrency: 4 });
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    vi.stubGlobal("screen", { width: 390, height: 844 });
    expect((await load())()).toBe(true);
  });

  it("keeps the poster without WebGL, or on a weak device even with WebGL", async () => {
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }) });
    stubNav({ hardwareConcurrency: 8 });
    expect((await load())()).toBe(false);
    gl();
    stubNav({ hardwareConcurrency: 2 });
    expect((await load())()).toBe(false);
  });
});
