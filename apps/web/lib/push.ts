/**
 * Web push for bot owners (#94): the browser side of apps/worker/src/push/route.ts. The worker sends the alerts;
 * public/sw.js shows them and opens /me on a tap.
 */
import type { WalletSession } from "./wallet";
import { postJson } from "./worker";

export const PUSH_SUBSCRIBE_PATH = "/push/subscribe";
export const PUSH_UNSUBSCRIBE_PATH = "/push/unsubscribe";

/** `ios_install`: iPhone Safari outside a Home Screen app, where push doesn't exist (iOS 16.4+ allows it there). */
export type PushState = "unsupported" | "ios_install" | "blocked" | "off" | "on";

type Auth = Pick<WalletSession, "authKind" | "getAuthToken">;

interface BrowserLike {
  navigator: { userAgent: string; platform?: string; maxTouchPoints?: number; standalone?: boolean; serviceWorker?: unknown };
  matchMedia?: (query: string) => { matches: boolean };
  PushManager?: unknown;
  Notification?: unknown;
}

/** What this browser can do before anything is asked. */
export function pushSupport(w: BrowserLike): "unsupported" | "ios_install" | "ok" {
  const n = w.navigator;
  // iPadOS reports itself as a Mac with touch.
  const ios = /iPad|iPhone|iPod/.test(n.userAgent) || (n.platform === "MacIntel" && (n.maxTouchPoints ?? 0) > 1);
  const standalone = n.standalone === true || Boolean(w.matchMedia?.("(display-mode: standalone)").matches);
  if (ios && !standalone) return "ios_install";
  return n.serviceWorker && w.PushManager && w.Notification ? "ok" : "unsupported";
}

/** The VAPID public key (base64url) as the bytes `pushManager.subscribe` takes. */
export function vapidKeyBytes(key: string): Uint8Array<ArrayBuffer> {
  const b64 = key.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(key.length / 4) * 4, "=");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

const registration = () => navigator.serviceWorker.getRegistration("/");

export async function readPushState(): Promise<PushState> {
  const support = pushSupport(window);
  if (support !== "ok") return support;
  if (Notification.permission === "denied") return "blocked";
  const sub = await (await registration())?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

/** Asks for permission (call it straight from the tap), subscribes, and saves the subscription with the worker. */
export async function turnOnPush(workerUrl: string, auth: Auth, vapidKey: string): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission === "denied") return "blocked";
  if (permission !== "granted") return "off";
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidKeyBytes(vapidKey) }));
  try {
    await postJson({ url: workerUrl + PUSH_SUBSCRIBE_PATH, auth, body: { subscription: sub.toJSON() }, timeoutMs: 15_000, noAnswer: "Alerts didn't switch on. Please try again." });
  } catch (e) {
    await sub.unsubscribe().catch(() => {}); // not saved, so don't look "on"
    throw e;
  }
  return "on";
}

export async function turnOffPush(workerUrl: string, auth: Auth): Promise<PushState> {
  const sub = await (await registration())?.pushManager.getSubscription();
  if (!sub) return "off";
  // Unsubscribed here either way: if the worker missed this, its next send gets 410 and deletes the row.
  await postJson({ url: workerUrl + PUSH_UNSUBSCRIBE_PATH, auth, body: { endpoint: sub.endpoint }, timeoutMs: 15_000, noAnswer: "" }).catch(() => {});
  await sub.unsubscribe();
  return "off";
}
