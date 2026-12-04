// Feature checks for the ribbon. Each reads globals at call time so tests can stub them.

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

// Weak-device heuristic: fall back to the static SVG instead of spending GPU/CPU on a 60 fps scene.
export function isLowPower(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (nav.hardwareConcurrency !== undefined && nav.hardwareConcurrency <= 2) return true;
  if (nav.deviceMemory !== undefined && nav.deviceMemory <= 2) return true;
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  const small = typeof screen !== "undefined" && Math.min(screen.width, screen.height) < 500;
  return coarse && small;
}

// Probed once per page: each probe creates a WebGL context, and React re-reads the snapshot on every render.
let sceneOK: boolean | undefined;
export const sceneAvailable = () => (sceneOK ??= detectWebGL() && !isLowPower());
