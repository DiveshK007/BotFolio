import type { IncomingMessage } from "node:http";
import { corsRoute } from "../auth/cors";
import { Throttle } from "../auth/throttle";
import type { Queryable } from "../scheduler/db";
import { sendJson, type Routes } from "../server";
import { USER_ACTIONS } from "./stats";
import { TEAM_WALLETS } from "./team";

export const PLAYER_PATH = "/player";
export const PLAYER_PER_IP_PER_MINUTE = 120;
const WALLET = /^0x[0-9a-f]{40}$/;

export interface Player {
  wallet: string;
  qie_name: string | null;
  /** Their first user-signed action (stats.ts USER_ACTIONS), null before any. */
  first_seen: string | null;
  /** User-signed txs, the same count /stats uses. */
  actions: number;
  /** On our public team list (docs/independent-wallets.md). */
  team: boolean;
  bots: { id: string; name: string; emoji: string; status: string; created_at: string }[];
}

/** Everything /player/[wallet] shows. Every value is public on QIE; null when the wallet has neither a bot nor an action. */
export async function player(db: Queryable, wallet: string, team: readonly string[] = TEAM_WALLETS): Promise<Player | null> {
  const [bots, seen, name] = await Promise.all([
    db.query<Player["bots"][number]>(
      `select id::text, name, emoji, status::text as status, created_at from bots
       where lower(owner_wallet) = $1 and created_tx is not null and not is_house order by id`,
      [wallet],
    ),
    db.query<{ first_seen: Date | null; actions: number }>(
      `with ${USER_ACTIONS} select min(at) as first_seen, count(distinct tx)::int as actions from user_actions where lower(wallet) = $1`,
      [wallet],
    ),
    db.query<{ qie_name: string | null }>("select qie_name from qie_names where lower(wallet_address) = $1", [wallet]),
  ]);
  const { first_seen, actions } = seen.rows[0] ?? { first_seen: null, actions: 0 };
  if (bots.rows.length === 0 && actions === 0) return null;
  return {
    wallet,
    qie_name: name.rows[0]?.qie_name ?? null,
    first_seen: first_seen ? new Date(first_seen).toISOString() : null,
    actions,
    team: team.some((w) => w.toLowerCase() === wallet),
    bots: bots.rows.map((b) => ({ ...b, created_at: new Date(b.created_at).toISOString() })),
  };
}

export interface PlayerRouteOptions {
  /** null = no DATABASE_URL: every call gets 503. */
  db: Queryable | null;
  origins: ReadonlySet<string>;
  clientIp: (req: IncomingMessage) => string;
  now?: () => number;
}

/** GET /player?wallet=0x… → a wallet's .qie name, first action and bots (#422). Public, no sign-in. */
export function playerRoutes({ db, origins, clientIp, now = Date.now }: PlayerRouteOptions): Routes {
  const perIp = new Throttle(PLAYER_PER_IP_PER_MINUTE, 60_000, 50_000, now);

  return corsRoute("GET", PLAYER_PATH, origins, async (req, res) => {
    if (!db) return sendJson(res, 503, { ok: false, error: { code: "PLAYER_DISABLED", message: "Player pages aren't switched on yet." } });
    const wait = perIp.take(clientIp(req));
    if (wait !== null) {
      res.setHeader("retry-after", String(wait));
      return sendJson(res, 429, { ok: false, error: { code: "RATE_LIMITED_IP", message: "Too many requests. Wait a minute.", retryAfterSeconds: wait } });
    }
    const wallet = (new URL(req.url ?? "/", "http://worker").searchParams.get("wallet") ?? "").toLowerCase();
    if (!WALLET.test(wallet)) return sendJson(res, 400, { ok: false, error: { code: "BAD_REQUEST", message: "Give a wallet address." } });
    const found = await player(db, wallet);
    if (!found) return sendJson(res, 404, { ok: false, error: { code: "NOT_FOUND", message: "No bot or action from this wallet yet." } });
    return sendJson(res, 200, { ok: true, player: found });
  });
}
