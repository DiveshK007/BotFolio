import type { PGlite } from "@electric-sql/pglite";
import webpush from "web-push";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { notifyOwners, setUpPush, type SendPush } from "../../src/push/notify";
import type { Queryable } from "../../src/scheduler/db";
import { addSlot, testDb } from "../decisions/helpers";

const ist = (time: string) => new Date(`${time}+05:30`);
const MORNING = ist("2026-12-04T10:30:00"); // after the 09:00 slot, before the 20:00 cutoff
const OWNER7 = `0x${"7".padStart(40, "0")}`;
const OWNER8 = `0x${"8".padStart(40, "0")}`;
const TWO_HOURS = 120 * 60_000;
const ALL = ["big_move", "daily_call", "v2"] as const;

let pg: PGlite;
let db: Queryable;
let sent: { endpoint: string; body: string; url: string }[];
let send: SendPush;
const log = { info: vi.fn(), warn: vi.fn() };

async function subscribe(owner: string, endpoint = `https://fcm.googleapis.com/fcm/send/${owner}`) {
  await pg.query("insert into push_subscriptions (owner_wallet, endpoint, p256dh, auth) values ($1, $2, 'BKey', 'auth')", [owner, endpoint]);
}

let slots = 0;
async function bigMove(botId: number, side: "BUY" | "SELL", bps: number, actionIndex = 0) {
  const slot = await addSlot(pg, `2026-12-04T09:0${slots++}:00`, "debut");
  const { rows } = await pg.query<{ id: string }>(
    `insert into decisions (bot_id, version, slot_id, prompt_version, model, input_json, input_hash, status)
     values ($1, 1, $2, 'p', 'm', '{}', decode(repeat('00', 32), 'hex'), 'executed') returning id::text as id`,
    [botId, slot.id],
  );
  await pg.query(
    `insert into big_moves (decision_id, action_index, order_id, bot_id, asset, side, bps, runner_sig, deadline)
     values ($1::uuid, $2::int, decode(md5($1::text || $2::text) || md5($1::text), 'hex'), $3, 'GOLD', $4, $5, '\\x00', $6)`,
    [rows[0]!.id, actionIndex, botId, side, bps, new Date(MORNING.getTime() + TWO_HOURS)],
  );
}

async function dailyView(botId: number, called = false) {
  const day = Math.floor((MORNING.getTime() / 1000 + 19_800) / 86_400);
  await pg.query("insert into daily_calls (bot_id, day, bot_up, bot_up_sig, user_wallet, user_up) values ($1, $2, true, '\\x00', $3, $4)", [
    botId,
    day,
    called ? `0x${String(botId).padStart(40, "0")}` : null,
    called ? true : null,
  ]);
}

async function proposal(botId: number, approveBy: Date) {
  const config = { version: 2, season: 1, approve_by: approveBy.toISOString() };
  await pg.query(
    `insert into bot_versions (bot_id, version, rules_text, max_per_coin_bps, max_trades_per_day, config_json, config_hash, source)
     values ($1, 2, 'r2', 2500, 4, $2, decode(repeat('11', 32), 'hex'), 'season_v2')`,
    [botId, JSON.stringify(config)],
  );
}

const pass = (kinds: readonly (typeof ALL)[number][] = ALL, now = MORNING, ttlMs = TWO_HOURS) => notifyOwners({ db, send, log, ttlMs }, kinds, now);

beforeEach(async () => {
  ({ pg, db } = await testDb());
  await pg.query("update bots set name = 'AlphaWolf' where id = 7");
  await pg.query("update bots set name = 'Quiet Bot' where id = 8");
  sent = [];
  send = async (sub, payload) => {
    const p = JSON.parse(payload) as { body: string; url: string };
    sent.push({ endpoint: sub.endpoint, body: p.body, url: p.url });
  };
  log.info.mockClear();
  log.warn.mockClear();
}, 30_000);
afterEach(() => pg.close());

describe("push triggers (#94)", () => {
  it("a waiting big move reaches its owner with the real TTL, and only once that IST day", async () => {
    await subscribe(OWNER7);
    await bigMove(7, "BUY", 3500);
    await bigMove(7, "SELL", 6000); // a second one the same day: no second alert
    expect(await pass()).toBe(1);
    expect(sent).toEqual([
      { endpoint: `https://fcm.googleapis.com/fcm/send/${OWNER7}`, body: "AlphaWolf wants to put 35% of its cash into Gold. It waits 2 hours for your OK.", url: "/me" },
    ]);
    expect(await pass()).toBe(0);
    // The next IST day's claim is free again, but a move past its deadline isn't alerted.
    await pg.query("delete from push_sent");
    expect(await pass(ALL, new Date(MORNING.getTime() + TWO_HOURS))).toBe(0);
  });

  it("words a SELL and a non-hour TTL plainly", async () => {
    await subscribe(OWNER7);
    await bigMove(7, "SELL", 6250);
    await pass(ALL, MORNING, 90 * 60_000);
    expect(sent[0]!.body).toBe("AlphaWolf wants to sell 62.5% of its Gold. It waits 90 minutes for your OK.");
  });

  it("sends only the kinds asked for, only to owners who turned alerts on, never for house bots", async () => {
    await subscribe(OWNER7);
    await bigMove(7, "BUY", 3500);
    await bigMove(8, "BUY", 3500); // owner 8 has no subscription
    expect(await pass(["v2"])).toBe(0);
    await pg.query("update bots set is_house = true where id = 7");
    expect(await pass(["big_move"])).toBe(0);
    // Nothing was claimed for a bot without a subscriber, so turning alerts on later the same day still works.
    expect((await pg.query("select * from push_sent")).rows).toEqual([]);
    await subscribe(OWNER8);
    expect(await pass(["big_move"])).toBe(1);
    expect(sent[0]!.body).toMatch(/^Quiet Bot wants/);
  });

  it("Daily Call: owners who haven't called yet, before 20:00 IST only", async () => {
    await subscribe(OWNER7);
    await subscribe(OWNER8);
    await dailyView(7);
    await dailyView(8, true); // already called
    expect(await pass(["daily_call"], ist("2026-12-04T20:00:00"))).toBe(0);
    expect(await pass(["daily_call"])).toBe(1);
    expect(sent).toEqual([{ endpoint: `https://fcm.googleapis.com/fcm/send/${OWNER7}`, body: "Today's Daily Call is open until 20:00. Up or down?", url: "/me" }]);
  });

  it("v2: an open proposal on the close's evening, not an expired one, not again after midnight", async () => {
    await subscribe(OWNER7);
    await subscribe(OWNER8);
    await proposal(7, ist("2026-12-05T08:30:00")); // S1 closed Dec 4 21:30, approve by 08:30 next morning
    await proposal(8, ist("2026-12-04T08:30:00")); // an earlier close's, expired
    expect(await pass(["v2"], ist("2026-12-04T21:40:00"))).toBe(1);
    expect(sent[0]!.body).toBe("Season 1 is over. AlphaWolf's v2 is ready for your OK.");
    expect(await pass(["v2"], ist("2026-12-05T02:00:00"))).toBe(0); // a restart reruns season_close
  });

  it("drops a subscription the push service says is gone (404/410) and notes other failures", async () => {
    await subscribe(OWNER7, "https://fcm.googleapis.com/fcm/send/gone");
    await subscribe(OWNER7, "https://fcm.googleapis.com/fcm/send/flaky");
    await subscribe(OWNER7, "https://fcm.googleapis.com/fcm/send/fine");
    await bigMove(7, "BUY", 3500);
    send = async (sub) => {
      if (sub.endpoint.endsWith("gone")) throw Object.assign(new Error("Gone"), { statusCode: 410 });
      if (sub.endpoint.endsWith("flaky")) throw Object.assign(new Error("Server error https://secret"), { statusCode: 500 });
    };
    expect(await pass()).toBe(1);
    const { rows } = await pg.query<{ endpoint: string; last_error: string | null }>("select endpoint, last_error from push_subscriptions order by id");
    expect(rows).toEqual([
      { endpoint: "https://fcm.googleapis.com/fcm/send/flaky", last_error: "http_500" },
      { endpoint: "https://fcm.googleapis.com/fcm/send/fine", last_error: null },
    ]);
    expect(JSON.stringify(log.warn.mock.calls)).not.toContain("secret");
  });
});

describe("setUpPush (#94)", () => {
  const vapid = webpush.generateVAPIDKeys();
  const env = { VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey, VAPID_SUBJECT: "mailto:alerts@example.com" };

  it("is off, and says why once, without keys, with PUSH_DISABLED, or with keys web-push refuses", () => {
    expect(setUpPush({ env: {}, log, ttlMs: TWO_HOURS }).on).toBe(false);
    expect(log.info).toHaveBeenLastCalledWith("push.disabled", { env: "VAPID_PUBLIC_KEY,VAPID_PRIVATE_KEY,VAPID_SUBJECT" });
    expect(setUpPush({ env: { ...env, PUSH_DISABLED: "true" }, log, ttlMs: TWO_HOURS, send }).on).toBe(false);
    expect(setUpPush({ env: { ...env, VAPID_SUBJECT: "not a url" }, log, ttlMs: TWO_HOURS }).on).toBe(false);
    expect(log.warn).toHaveBeenLastCalledWith("push.disabled", expect.objectContaining({ why: "refused by web-push" }));
    // Off means kick does nothing at all, not even a query.
    const query = vi.fn();
    setUpPush({ env: {}, log, ttlMs: TWO_HOURS }).kick({ query }, ALL);
    expect(query).not.toHaveBeenCalled();
  });

  it("is on with real keys; kick never throws or waits, and a failing pass is only logged", async () => {
    expect(setUpPush({ env, log, ttlMs: TWO_HOURS }).on).toBe(true);
    const push = setUpPush({ env: {}, log, ttlMs: TWO_HOURS, send, now: () => MORNING });
    expect(push.on).toBe(true);
    const broken: Queryable = { query: () => Promise.reject(Object.assign(new Error("db down postgres://pw"), { code: "ECONNREFUSED" })) };
    expect(push.kick(broken, ALL)).toBeUndefined();
    await subscribe(OWNER7);
    await bigMove(7, "BUY", 3500);
    push.kick(db, ALL);
    await vi.waitFor(() => expect(log.info).toHaveBeenCalledWith("push.sent", { kinds: "big_move,daily_call,v2", sent: 1 }));
    expect(log.warn).toHaveBeenCalledWith("push.pass_failed", { kinds: "big_move,daily_call,v2", error: "ECONNREFUSED" });
  });
});
