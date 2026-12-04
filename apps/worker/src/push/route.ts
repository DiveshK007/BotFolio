import { authedRoute } from "../auth/middleware";
import type { Log } from "../auth/log";
import type { Authenticator } from "../auth/types";
import type { Queryable } from "../scheduler/db";
import type { Routes } from "../server";

export const PUSH_SUBSCRIBE_PATH = "/push/subscribe";
export const PUSH_UNSUBSCRIBE_PATH = "/push/unsubscribe";

/** Per owner wallet: one per browser or phone they turned alerts on in. The oldest go first. */
export const MAX_SUBSCRIPTIONS = 10;

/**
 * Browsers' push services. The worker POSTs to whatever endpoint is stored, so only these hosts are taken.
 * UNVERIFIED as complete: Chrome/Edge-on-Android (FCM), Firefox (Mozilla autopush), Safari and iOS 16.4+ home-screen
 * apps (Apple), Edge on Windows (WNS). Add a host here if a real browser's endpoint is refused.
 */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];
const KEY = /^[A-Za-z0-9_-]+$/;

export interface PushRouteOptions {
  origins: ReadonlySet<string>;
  auth: Authenticator;
  log: Log;
  /** null = no DATABASE_URL, or push is off (no VAPID keys, PUSH_DISABLED): every call gets 503. */
  db: Queryable | null;
}

const refusal = (status: number, code: string, message: string) => ({ status, body: { ok: false, error: { code, message } } });

/** The https endpoint of a known push service, as the browser gave it (unsubscribe matches it exactly), or null. */
export function pushEndpoint(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 1000 || !raw.startsWith("https://")) return null;
  try {
    const url = new URL(raw);
    return !url.username && !url.password && !url.port && PUSH_HOSTS.some((h) => h.test(url.hostname)) ? raw : null;
  } catch {
    return null;
  }
}

/**
 * The owner's alerts (#94). Signed in:
 *  - POST /push/subscribe `{ subscription: PushSubscription.toJSON() }` → saved for the caller's bot-owning wallet.
 *    The same endpoint again just updates it. Someone with no bot gets 404: alerts are only about a bot.
 *  - POST /push/unsubscribe `{ endpoint }` → removed, if it is one of the caller's.
 */
export function pushRoutes({ origins, auth, log, db }: PushRouteOptions): Routes {
  return {
    ...authedRoute({
      path: PUSH_SUBSCRIBE_PATH,
      origins,
      auth,
      log,
      async handle({ identity, body }) {
        if (!db) return refusal(503, "PUSH_DISABLED", "Alerts aren't switched on yet.");
        const sub = (body as { subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } } | null)?.subscription;
        const endpoint = pushEndpoint(sub?.endpoint);
        const { p256dh, auth: secret } = sub?.keys ?? {};
        const keyOk = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max && KEY.test(v);
        if (!endpoint || !keyOk(p256dh, 200) || !keyOk(secret, 100)) {
          return refusal(400, "BAD_REQUEST", "That browser's alert details didn't look right.");
        }
        const { rows } = await db.query<{ owner: string }>(
          `insert into push_subscriptions (owner_wallet, endpoint, p256dh, auth)
           select b.owner_wallet, $2::text, $3::text, $4::text from bots b
           where b.owner_wallet = any($1::text[]) and not b.is_house order by b.id limit 1
           on conflict (endpoint) do update set owner_wallet = excluded.owner_wallet, p256dh = excluded.p256dh,
             auth = excluded.auth, last_error = null
           returning owner_wallet as owner`,
          [identity.wallets, endpoint, p256dh, secret],
        );
        if (!rows[0]) return refusal(404, "NO_BOT", "Make your bot first. Alerts are about your bot.");
        await db.query(
          `delete from push_subscriptions where owner_wallet = $1::text and id not in (
             select id from push_subscriptions where owner_wallet = $1::text order by id desc limit ${MAX_SUBSCRIPTIONS})`,
          [rows[0].owner],
        );
        return { status: 200, body: { ok: true } };
      },
    }),
    ...authedRoute({
      path: PUSH_UNSUBSCRIBE_PATH,
      origins,
      auth,
      log,
      async handle({ identity, body }) {
        if (!db) return refusal(503, "PUSH_DISABLED", "Alerts aren't switched on yet.");
        const endpoint = (body as { endpoint?: unknown } | null)?.endpoint;
        if (typeof endpoint !== "string" || endpoint.length > 1000) return refusal(400, "BAD_REQUEST", "Which browser? Send its endpoint.");
        await db.query("delete from push_subscriptions where endpoint = $1::text and owner_wallet = any($2::text[])", [endpoint, identity.wallets]);
        return { status: 200, body: { ok: true } };
      },
    }),
  };
}
