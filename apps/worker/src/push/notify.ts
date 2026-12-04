import { ASSETS, istDay } from "@botfolio/shared";
import webpush from "web-push";
import { secret, type Env } from "../auth/env";
import { SEASON_OPEN } from "../big-moves/route";
import { callsCloseAt } from "../decisions/secrecy";
import type { Queryable } from "../scheduler/db";
import { errorLabel, type Log } from "../scheduler/log";
import { APPROVE_WINDOW_MS } from "../v2/job";

export type PushKind = "big_move" | "daily_call" | "v2";

export interface Notice {
  botId: string;
  owner: string;
  kind: PushKind;
  body: string;
}

export interface Subscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Sends one payload. Throws like web-push: a `statusCode` when the push service answered. */
export type SendPush = (subscription: Subscription, payload: string) => Promise<unknown>;

const SEND_TIMEOUT_MS = 10_000;
/** How long the push service keeps trying a phone that's off. A Daily Call alert is stale by 20:00 anyway. */
const PUSH_TTL_S = 6 * 3_600;

const pct = (bps: number) => `${(bps / 100).toFixed(bps % 100 ? 1 : 0)}%`;
const coin = (asset: string) => ASSETS.find((a) => a.id === asset)?.label ?? asset;
const wait = (ttlMs: number) => {
  const min = Math.round(ttlMs / 60_000);
  return min % 60 === 0 ? `${min / 60} hour${min === 60 ? "" : "s"}` : `${min} minutes`;
};
/** Only owners who turned alerts on: nobody else's alert is claimed, so turning them on later in the day still works. */
const SUBSCRIBED = "exists (select 1 from push_subscriptions s where s.owner_wallet = b.owner_wallet)";

/** What each owner should hear about now, before dedupe. Only the kinds asked for. */
export async function dueNotices(db: Queryable, kinds: readonly PushKind[], now: Date, ttlMs: number): Promise<Notice[]> {
  const out: Notice[] = [];
  if (kinds.includes("big_move")) {
    const { rows } = await db.query<{ bot_id: string; name: string; owner: string; asset: string; side: string; bps: number }>(
      `select distinct on (m.bot_id) m.bot_id::text as bot_id, b.name, b.owner_wallet as owner, m.asset::text as asset,
              m.side::text as side, m.bps
       from big_moves m join bots b on b.id = m.bot_id
       where m.status = 'pending' and m.deadline > $1::timestamptz and not b.is_house and ${SEASON_OPEN} and ${SUBSCRIBED}
       order by m.bot_id, m.created_at, m.id`,
      [now.toISOString()],
    );
    for (const r of rows) {
      const what = r.side === "BUY" ? `put ${pct(r.bps)} of its cash into ${coin(r.asset)}` : `sell ${pct(r.bps)} of its ${coin(r.asset)}`;
      out.push({ botId: r.bot_id, owner: r.owner, kind: "big_move", body: `${r.name} wants to ${what}. It waits ${wait(ttlMs)} for your OK.` });
    }
  }
  // A view exists only after the 09:00 slot (or the bot's debut) signed it; calls close at 20:00 IST.
  if (kinds.includes("daily_call") && now < callsCloseAt(now)) {
    const { rows } = await db.query<{ bot_id: string; owner: string }>(
      `select c.bot_id::text as bot_id, b.owner_wallet as owner
       from daily_calls c join bots b on b.id = c.bot_id
       where c.day = $1::int and c.user_wallet is null and c.user_up is null
         and b.status = 'active' and not b.is_house and ${SUBSCRIBED}`,
      [istDay(Math.floor(now.getTime() / 1000))],
    );
    for (const r of rows) out.push({ botId: r.bot_id, owner: r.owner, kind: "daily_call", body: "Today's Daily Call is open until 20:00. Up or down?" });
  }
  if (kinds.includes("v2")) {
    // The same proposal /me shows (apps/worker/src/owner/route.ts), while its approve_by is still ahead.
    const { rows } = await db.query<{ bot_id: string; name: string; owner: string; version: number; season: string | null; approve_by: string | null }>(
      `select p.bot_id::text as bot_id, b.name, b.owner_wallet as owner, p.version,
              p.config_json ->> 'season' as season, p.config_json ->> 'approve_by' as approve_by
       from bot_versions p join bots b on b.id = p.bot_id
       where p.source = 'season_v2' and p.committed_tx is null and b.status = 'active' and not b.is_house and ${SUBSCRIBED}
         and p.version = 1 + (select max(v.version) from bot_versions v
                              where v.bot_id = p.bot_id and (v.committed_tx is not null or v.source = 'create'))`,
    );
    const today = istDay(Math.floor(now.getTime() / 1000));
    for (const r of rows) {
      const approveBy = Date.parse(r.approve_by ?? "");
      if (!r.season || !(approveBy > now.getTime())) continue;
      // Only on the close's own IST day: a worker restart after midnight (season_close runs at start) mustn't alert again.
      if (istDay(Math.floor((approveBy - APPROVE_WINDOW_MS) / 1000)) !== today) continue;
      out.push({ botId: r.bot_id, owner: r.owner, kind: "v2", body: `Season ${r.season} is over. ${r.name}'s v${r.version} is ready for your OK.` });
    }
  }
  return out;
}

/**
 * One pass: claim each due notice in `push_sent` (at most one per kind per bot per IST day), then send it to every
 * subscription of its owner. Claimed before sending, so a failed send is not retried that day. A subscription the
 * push service says is gone (404/410) is deleted; any other failure is noted in `last_error`.
 */
export async function notifyOwners(
  deps: { db: Queryable; send: SendPush; log: Log; ttlMs: number },
  kinds: readonly PushKind[],
  now: Date,
): Promise<number> {
  const { db, send, log } = deps;
  const day = istDay(Math.floor(now.getTime() / 1000));
  let sent = 0;
  for (const notice of await dueNotices(db, kinds, now, deps.ttlMs)) {
    const { rows: claimed } = await db.query(
      `insert into push_sent (bot_id, kind, day) values ($1::bigint, $2::text, $3::int) on conflict do nothing returning bot_id`,
      [notice.botId, notice.kind, day],
    );
    if (claimed.length === 0) continue;
    const { rows: subs } = await db.query<{ id: string; endpoint: string; p256dh: string; auth: string }>(
      `select id::text as id, endpoint, p256dh, auth from push_subscriptions where owner_wallet = $1::text order by id`,
      [notice.owner],
    );
    const payload = JSON.stringify({ title: "BotFolio", body: notice.body, url: "/me" });
    for (const s of subs) {
      try {
        await send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload);
        await db.query("update push_subscriptions set last_error = null where id = $1::bigint and last_error is not null", [s.id]);
        sent++;
      } catch (error) {
        const status = (error as { statusCode?: unknown }).statusCode;
        if (status === 404 || status === 410) {
          await db.query("delete from push_subscriptions where id = $1::bigint", [s.id]);
          log.info("push.subscription_gone", { status });
        } else {
          const label = typeof status === "number" ? `http_${status}` : errorLabel(error);
          await db.query("update push_subscriptions set last_error = $2::text where id = $1::bigint", [s.id, label]);
          log.warn("push.send_failed", { kind: notice.kind, botId: notice.botId, error: label });
        }
      }
    }
  }
  return sent;
}

export interface Pusher {
  /** False when push is off: the subscribe routes then answer 503. */
  on: boolean;
  /**
   * Starts a pass in the background and returns at once: never awaited by a slot, sweep or close, and its
   * errors are only logged. Passes run one after another, never two at once.
   */
  kick(db: Queryable, kinds: readonly PushKind[]): void;
}

/**
 * Web push, or a no-op when it's off: `PUSH_DISABLED=true`, or any of `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
 * `VAPID_SUBJECT` missing or refused by web-push. The reason is logged once, here (names only, never values).
 */
export function setUpPush({ env, log, ttlMs, send, now = () => new Date() }: { env: Env; log: Log; ttlMs: number; send?: SendPush; now?: () => Date }): Pusher {
  const off: Pusher = { on: false, kick() {} };
  if (env.PUSH_DISABLED?.trim() === "true") {
    log.info("push.disabled", { env: "PUSH_DISABLED" });
    return off;
  }
  if (!send) {
    const publicKey = env.VAPID_PUBLIC_KEY?.trim() ?? "";
    const privateKey = secret(env, "VAPID_PRIVATE_KEY", 40);
    const subject = env.VAPID_SUBJECT?.trim() ?? "";
    const missing = [!publicKey && "VAPID_PUBLIC_KEY", !privateKey && "VAPID_PRIVATE_KEY", !subject && "VAPID_SUBJECT"].filter(Boolean);
    if (missing.length > 0 || !privateKey) {
      log.info("push.disabled", { env: missing.join(",") });
      return off;
    }
    try {
      webpush.setVapidDetails(subject, publicKey, privateKey); // throws on a bad subject or key
    } catch {
      log.warn("push.disabled", { env: "VAPID_PUBLIC_KEY,VAPID_PRIVATE_KEY,VAPID_SUBJECT", why: "refused by web-push" });
      return off;
    }
    send = (subscription, payload) => webpush.sendNotification(subscription, payload, { TTL: PUSH_TTL_S, timeout: SEND_TIMEOUT_MS });
  }
  const deps = { send, log, ttlMs };
  let chain: Promise<unknown> = Promise.resolve();
  return {
    on: true,
    kick(db, kinds) {
      chain = chain
        .then(() => notifyOwners({ ...deps, db }, kinds, now()))
        .then(
          (sent) => sent > 0 && log.info("push.sent", { kinds: kinds.join(","), sent }),
          (error: unknown) => log.warn("push.pass_failed", { kinds: kinds.join(","), error: errorLabel(error) }),
        );
    },
  };
}
