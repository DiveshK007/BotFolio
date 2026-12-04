import { describe, expect, it } from "vitest";
import { ALERTS_LINE } from "@/components/me/AlertsToggle";
import { pushSupport, vapidKeyBytes } from "./push";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const CHROME = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const full = { PushManager: {}, Notification: {} };

describe("pushSupport (#94)", () => {
  it("asks iPhone and iPad users to install first, outside a Home Screen app", () => {
    expect(pushSupport({ navigator: { userAgent: IPHONE } })).toBe("ios_install");
    expect(pushSupport({ navigator: { userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 5 } })).toBe("ios_install");
    expect(pushSupport({ ...full, navigator: { userAgent: IPHONE, serviceWorker: {} }, matchMedia: () => ({ matches: true }) })).toBe("ok");
  });

  it("is ok with a service worker, PushManager and Notification, unsupported without", () => {
    expect(pushSupport({ ...full, navigator: { userAgent: CHROME, serviceWorker: {} } })).toBe("ok");
    expect(pushSupport({ Notification: {}, navigator: { userAgent: CHROME, serviceWorker: {} } })).toBe("unsupported");
  });
});

it("turns a base64url VAPID public key into its 65 bytes", () => {
  const key = "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM";
  const bytes = vapidKeyBytes(key);
  expect(bytes).toHaveLength(65);
  expect(bytes[0]).toBe(4); // uncompressed P-256 point
});

it("alert copy stays play-money plain", () => {
  expect(Object.values(ALERTS_LINE).join(" ")).not.toMatch(/invest|earn|profit|trustless|decentrali|prize|money|\$/i);
});
