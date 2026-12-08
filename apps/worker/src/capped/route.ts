import type { IncomingMessage } from "node:http";
import { createPublicClient, http, parseAbi, type Address, type LocalAccount, type PublicClient } from "viem";
import { corsRoute } from "../auth/cors";
import { Throttle } from "../auth/throttle";
import type { Queryable } from "../scheduler/db";
import { publicJson } from "../decisions/json";
import { sendJson, type Routes } from "../server";
import { CAPPED_TESTNET_CHAIN_ID, proposeRealOrder, type CappedConfig, type PaperOrder, type VaultReads } from "./propose";

export const CAPPED_PATH = "/capped/propose";
const PER_IP_PER_MINUTE = 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const WALLET = /^0x[0-9a-f]{40}$/;
const VAULT_ABI = parseAbi([
  "function balanceOf(address account, address token) view returns (uint256)",
  "function capsActive(address account) view returns (bool)",
  "function router() view returns (address)",
]);
const ROUTER_ABI = parseAbi(["function getAmountsOut(uint256 amountIn, address[] path) view returns (uint256[])"]);

/** The vault's books and its router's quote, read from QIE testnet. */
export function vaultReads(client: PublicClient, vault: Address): VaultReads {
  let router: Promise<Address> | null = null;
  return {
    balanceOf: (account, token) => client.readContract({ address: vault, abi: VAULT_ABI, functionName: "balanceOf", args: [account, token] }),
    capsActive: (account) => client.readContract({ address: vault, abi: VAULT_ABI, functionName: "capsActive", args: [account] }),
    async quote(amountIn, tokenIn, tokenOut) {
      router ??= client.readContract({ address: vault, abi: VAULT_ABI, functionName: "router" });
      const amounts = await client.readContract({ address: await router, abi: ROUTER_ABI, functionName: "getAmountsOut", args: [amountIn, [tokenIn, tokenOut]] });
      return amounts[1] ?? 0n;
    },
  };
}

export function testnetClient(cfg: CappedConfig): PublicClient {
  return createPublicClient({
    chain: { id: CAPPED_TESTNET_CHAIN_ID, name: "QIE testnet", nativeCurrency: { name: "QIE", symbol: "QIE", decimals: 18 }, rpcUrls: { default: { http: [cfg.rpcUrl] } } },
    transport: http(cfg.rpcUrl, { timeout: 10_000 }),
  });
}

export interface CappedRouteOptions {
  /** null = switched off (the default): every call gets 503. */
  source: { db: Queryable; cfg: CappedConfig; runner: LocalAccount; reads: VaultReads } | null;
  origins: ReadonlySet<string>;
  clientIp: (req: IncomingMessage) => string;
  now?: () => number;
}

/**
 * GET /capped/propose?decision=<uuid>&account=0x… → a runner-signed RealOrder for each of the decision's
 * gate-approved orders (#423). Testnet only. The account must own the decision's bot: only it can send the swap
 * (the vault checks msg.sender), and this keeps a bot's calls to its owner's own money.
 */
export function cappedRoutes({ source, origins, clientIp, now = Date.now }: CappedRouteOptions): Routes {
  const perIp = new Throttle(PER_IP_PER_MINUTE, 60_000, 50_000, now);
  return corsRoute("GET", CAPPED_PATH, origins, async (req, res) => {
    if (!source) return sendJson(res, 503, { ok: false, error: { code: "CAPPED_DISABLED", message: "The testnet vault isn't switched on." } });
    const wait = perIp.take(clientIp(req));
    if (wait !== null) {
      res.setHeader("retry-after", String(wait));
      return sendJson(res, 429, { ok: false, error: { code: "RATE_LIMITED_IP", message: "Too many requests. Wait a minute.", retryAfterSeconds: wait } });
    }
    const q = new URL(req.url ?? "/", "http://worker").searchParams;
    const decision = q.get("decision") ?? "";
    const account = (q.get("account") ?? "").toLowerCase();
    if (!UUID.test(decision) || !WALLET.test(account)) {
      return sendJson(res, 400, { ok: false, error: { code: "BAD_REQUEST", message: "Give a decision id and your wallet." } });
    }
    const { rows } = await source.db.query<{ owner: string; gate: { orders?: PaperOrder[] } | null }>(
      "select lower(b.owner_wallet) as owner, d.gate_result as gate from decisions d join bots b on b.id = d.bot_id where d.id = $1::uuid",
      [decision],
    );
    const row = rows[0];
    if (!row) return sendJson(res, 404, { ok: false, error: { code: "NOT_FOUND", message: "No such decision." } });
    if (row.owner !== account) return sendJson(res, 403, { ok: false, error: { code: "NOT_OWNER", message: "Only the bot's owner can trade its calls." } });
    const nowS = BigInt(Math.floor(now() / 1000));
    const proposals = [];
    for (const paper of row.gate?.orders ?? []) {
      const p = await proposeRealOrder(source.cfg, source.reads, source.runner, account as Address, paper, nowS);
      proposals.push("order" in p ? { order: p.order, sig: p.sig } : p);
    }
    return sendJson(res, 200, publicJson({ ok: true, chainId: source.cfg.chainId, vault: source.cfg.vault, proposals }));
  });
}
