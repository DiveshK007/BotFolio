import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import type { PGlite } from "@electric-sql/pglite";
import type { Hex } from "viem";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuthenticator } from "../../src/auth/authenticator";
import { RelayJwt } from "../../src/auth/jwt";
import { HealthState } from "../../src/health";
import { MAX_SUBSCRIPTIONS, PUSH_SUBSCRIBE_PATH, PUSH_UNSUBSCRIBE_PATH, pushRoutes } from "../../src/push/route";
import type { Queryable } from "../../src/scheduler/db";
import { createWorkerServer } from "../../src/server";
import { testDb } from "../decisions/helpers";

const OWNER = `0x${"7".padStart(40, "0")}`; // owns bot 7 in testDb
const OTHER = `0x${"8".padStart(40, "0")}`; // owns bot 8
const NO_BOT = `0x${"c3".repeat(20)}`;
const ORIGIN = "https://app.example";
const jwt = new RelayJwt("test-only-secret-".padEnd(40, "x"));
const FCM = "https://fcm.googleapis.com/fcm/send/abc123";
const sub = (endpoint = FCM) => ({ subscription: { endpoint, expirationTime: null, keys: { p256dh: "BNcR-key_1", auth: "tBHI-auth" } } });

let pg: PGlite;
let server: Server;
let base: string;

async function start(db: Queryable | null) {
  server = createWorkerServer({
    health: new HealthState({ provider: "fake", capUsd: null }),
    routes: pushRoutes({ origins: new Set([ORIGIN]), auth: createAuthenticator({ jwt, privy: null }), log: vi.fn(), db }),
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

async function call(path: string, body: unknown, wallet: string | null = OWNER) {
  const headers: Record<string, string> = { "content-type": "application/json", origin: ORIGIN };
  if (wallet) Object.assign(headers, { authorization: `Bearer ${(await jwt.sign(wallet as Hex)).token}`, "x-botfolio-auth": "siwe" });
  const res = await fetch(`${base}${path}`, { method: "POST", headers, body: JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as { ok: boolean; error?: { code: string } } };
}

const rows = async () => (await pg.query<{ endpoint: string }>("select owner_wallet, endpoint, p256dh, auth from push_subscriptions order by id")).rows;

beforeEach(async () => {
  let db: Queryable;
  ({ pg, db } = await testDb());
  await start(db);
}, 30_000);
afterEach(async () => {
  await new Promise((done) => server.close(done));
  await pg.close();
});

describe("POST /push/subscribe and /push/unsubscribe (#94)", () => {
  it("needs a sign-in", async () => {
    expect((await call(PUSH_SUBSCRIBE_PATH, sub(), null)).status).toBe(401);
    expect((await call(PUSH_UNSUBSCRIBE_PATH, { endpoint: FCM }, null)).status).toBe(401);
    expect(await rows()).toEqual([]);
  });

  it("saves the subscription for the caller's bot-owning wallet, once per endpoint", async () => {
    expect(await call(PUSH_SUBSCRIBE_PATH, sub())).toEqual({ status: 200, body: { ok: true } });
    expect(await call(PUSH_SUBSCRIBE_PATH, sub())).toEqual({ status: 200, body: { ok: true } });
    expect(await rows()).toEqual([{ owner_wallet: OWNER, endpoint: FCM, p256dh: "BNcR-key_1", auth: "tBHI-auth" }]);
  });

  it("refuses someone with no bot, and an endpoint that isn't a known push service", async () => {
    expect((await call(PUSH_SUBSCRIBE_PATH, sub(), NO_BOT)).body.error?.code).toBe("NO_BOT");
    for (const bad of ["http://fcm.googleapis.com/x", "https://169.254.169.254/latest", "https://fcm.googleapis.com.evil.example/x", "https://fcm.googleapis.com:8443/x"]) {
      expect((await call(PUSH_SUBSCRIBE_PATH, sub(bad))).status).toBe(400);
    }
    expect((await call(PUSH_SUBSCRIBE_PATH, { subscription: { endpoint: FCM, keys: { p256dh: "a b", auth: "x" } } })).status).toBe(400);
    expect(await rows()).toEqual([]);
  });

  it(`keeps at most ${MAX_SUBSCRIPTIONS} per owner, the newest`, async () => {
    for (let i = 0; i <= MAX_SUBSCRIPTIONS; i++) await call(PUSH_SUBSCRIBE_PATH, sub(`https://web.push.apple.com/q${i}`));
    const kept = (await rows()).map((r) => r.endpoint);
    expect(kept).toHaveLength(MAX_SUBSCRIPTIONS);
    expect(kept).not.toContain("https://web.push.apple.com/q0");
  });

  it("removes only the caller's own subscription", async () => {
    await call(PUSH_SUBSCRIBE_PATH, sub());
    expect((await call(PUSH_UNSUBSCRIBE_PATH, { endpoint: FCM }, OTHER)).status).toBe(200);
    expect(await rows()).toHaveLength(1);
    expect((await call(PUSH_UNSUBSCRIBE_PATH, { endpoint: FCM })).status).toBe(200);
    expect(await rows()).toEqual([]);
  });

  it("answers 503 when push is off", async () => {
    await new Promise((done) => server.close(done));
    await start(null);
    expect((await call(PUSH_SUBSCRIBE_PATH, sub())).body.error?.code).toBe("PUSH_DISABLED");
  });
});
