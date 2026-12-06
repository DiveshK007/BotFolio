import { describe, expect, it } from "vitest";
import {
  CAP_MS,
  canLift,
  displayTarget,
  MIN_VISIBLE_MS,
  milestoneProgress,
  type Milestone,
  PRELOAD_DONE_EVENT,
  PRELOAD_INTRO_KEY,
  preloadGateScript,
} from "./preloader-logic";

const ALL: Milestone[] = ["fonts", "hydrate", "scene"];

describe("milestoneProgress", () => {
  it("is zero with nothing done and one with everything done", () => {
    expect(milestoneProgress(new Set())).toBe(0);
    expect(milestoneProgress(new Set(ALL))).toBe(1);
  });

  it("weights fonts and the scene heavier than hydration", () => {
    expect(milestoneProgress(new Set<Milestone>(["fonts"]))).toBeCloseTo(3 / 7);
    expect(milestoneProgress(new Set<Milestone>(["hydrate"]))).toBeCloseTo(1 / 7);
    expect(milestoneProgress(new Set<Milestone>(["scene", "hydrate"]))).toBeCloseTo(4 / 7);
  });
});

describe("displayTarget", () => {
  it("follows real progress before the cap", () => {
    expect(displayTarget(new Set<Milestone>(["fonts"]), 500)).toBeCloseTo(3 / 7);
  });

  it("forces completion at the cap even when a milestone never finished", () => {
    expect(displayTarget(new Set<Milestone>(), CAP_MS)).toBe(1);
  });
});

describe("canLift", () => {
  it("waits for full progress", () => {
    expect(canLift(0.9, 5000)).toBe(false);
  });

  it("waits for the minimum visible time", () => {
    expect(canLift(1, MIN_VISIBLE_MS - 1)).toBe(false);
    expect(canLift(1, MIN_VISIBLE_MS)).toBe(true);
  });
});

type Opts = {
  path?: string;
  nav?: string;
  session?: string;
  local?: string;
  motion?: string;
  reduce?: boolean;
  noNav?: boolean;
  storageFull?: boolean;
};

/** Runs the head gate string against fake browser globals. */
function runGate(o: Opts) {
  const dataset: Record<string, string> = {};
  if (o.motion) dataset.motion = o.motion;
  const session = new Map<string, string>();
  if (o.session) session.set(PRELOAD_INTRO_KEY, o.session);
  const local = new Map<string, string>();
  if (o.local) local.set("bf-motion", o.local);
  const timers: Array<() => void> = [];
  const events: string[] = [];
  const doc = {
    dataset,
    removeAttribute: (name: string) => {
      delete dataset[name.replace(/^data-/, "")];
    },
  };
  const fn = new Function(
    "document",
    "location",
    "sessionStorage",
    "localStorage",
    "matchMedia",
    "performance",
    "setTimeout",
    "dispatchEvent",
    "Event",
    preloadGateScript,
  );
  fn(
    { documentElement: doc, body: { children: [] }, addEventListener: () => {}, querySelectorAll: () => [] },
    { pathname: o.path ?? "/" },
    {
      getItem: (k: string) => session.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (o.storageFull) throw new Error("QuotaExceededError");
        session.set(k, v);
      },
    },
    { getItem: (k: string) => local.get(k) ?? null },
    () => ({ matches: !!o.reduce }),
    { getEntriesByType: () => (o.noNav ? [] : [{ type: o.nav ?? "navigate" }]) },
    (cb: () => void) => void timers.push(cb),
    (e: { type: string }) => void events.push(e.type),
    class {
      type: string;
      constructor(type: string) {
        this.type = type;
      }
    },
  );
  return { dataset, session, timers, events };
}

describe("preloadGateScript", () => {
  it("shows on the first navigation to the home page", () => {
    expect(runGate({}).dataset.preload).toBe("on");
  });

  it("never shows on deep links", () => {
    expect(runGate({ path: "/leaderboards" }).dataset.preload).toBeUndefined();
  });

  it("never shows again once the session has seen it", () => {
    expect(runGate({ session: "1" }).dataset.preload).toBeUndefined();
  });

  it("never shows on reload or back/forward", () => {
    expect(runGate({ nav: "reload" }).dataset.preload).toBeUndefined();
    expect(runGate({ nav: "back_forward" }).dataset.preload).toBeUndefined();
  });

  it("never shows under reduced motion or the pause-motion switch", () => {
    expect(runGate({ reduce: true }).dataset.preload).toBeUndefined();
    expect(runGate({ local: "1" }).dataset.preload).toBeUndefined();
    expect(runGate({ motion: "reduce" }).dataset.preload).toBeUndefined();
  });

  it("shows when the navigation timing API is missing", () => {
    expect(runGate({ noNav: true }).dataset.preload).toBe("on");
  });

  it("clears itself after the 6 s safety timeout and marks the session", () => {
    const r = runGate({});
    expect(r.timers).toHaveLength(1);
    r.timers[0]();
    expect(r.dataset.preload).toBeUndefined();
    expect(r.session.get(PRELOAD_INTRO_KEY)).toBe("1");
    expect(r.events).toEqual([PRELOAD_DONE_EVENT]);
  });

  it("releases the page even when the session write throws", () => {
    const r = runGate({ storageFull: true });
    r.timers[0]();
    expect(r.dataset.preload).toBeUndefined();
    expect(r.events).toEqual([PRELOAD_DONE_EVENT]);
  });
});
