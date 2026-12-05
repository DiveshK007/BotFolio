// Feature checks for the hero stage. Each reads globals at call time so tests can stub them.

export function detectWebGL(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") || c.getContext("webgl")) as WebGLRenderingContext | null;
    // Release the probe context: browsers cap live WebGL contexts per page, and the real scene needs one.
    gl?.getExtension?.("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

// Weak-device heuristic: keep the pre-rendered poster instead of spending GPU/CPU on a 60 fps scene.
// Phones are not weak by default: they run the live stage at a lower pixel ratio (see createStage). The core floor stays
// at 2 because Safari reports 4 for every device with fewer than 8 cores (every iPhone), so "<= 4" would freeze them all.
export function isLowPower(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.hardwareConcurrency !== undefined && nav.hardwareConcurrency <= 2) return true;
  if (nav.deviceMemory !== undefined && nav.deviceMemory <= 2) return true;
  return nav.connection?.saveData === true;
}

/** A phone-sized touch screen: the live stage drops its pixel ratio and shadow map there. */
export function isPhone(): boolean {
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  return coarse && typeof screen !== "undefined" && Math.min(screen.width, screen.height) < 500;
}

// Probed once per page: each probe creates a WebGL context, and React re-reads the snapshot on every render.
let sceneOK: boolean | undefined;
export const sceneAvailable = () => (sceneOK ??= detectWebGL() && !isLowPower());
