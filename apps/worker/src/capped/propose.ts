import { ASSETS, type AssetId } from "@botfolio/shared";
import { isAddress, type Address, type Hex, type LocalAccount } from "viem";

/**
 * Testnet-only proposer for the CappedVault prototype (#416, #423, docs/real-trading-path.md step A5).
 * Off unless CAPPED_VAULT_ADDRESS is set; refuses any chain but QIE testnet 1983, as the vault's constructor
 * refuses 1990. It turns a gate-approved paper order into a runner-signed RealOrder that the owner sends.
 */
export const CAPPED_TESTNET_CHAIN_ID = 1983;
const DEADLINE_S = 600n;
const BPS = 10_000n;

export interface CappedConfig {
  chainId: number;
  vault: Address;
  /** The vault's base token (the cash side of every swap). */
  base: Address;
  /** Testnet stand-ins for the paper assets, from CAPPED_ASSET_TOKENS ("GOLD=0x…,BTC=0x…"). Unlisted assets are skipped. */
  assets: Partial<Record<AssetId, Address>>;
  slippageBps: number;
  rpcUrl: string;
}

/** config null and no problems = switched off, the default. Problems are variable names only. */
export function cappedConfig(env: Record<string, string | undefined>): { config: CappedConfig | null; problems: string[] } {
  const vault = env.CAPPED_VAULT_ADDRESS?.trim() ?? "";
  if (!vault) return { config: null, problems: [] };
  const problems: string[] = [];
  const chainId = Number(env.CAPPED_CHAIN_ID?.trim() || CAPPED_TESTNET_CHAIN_ID);
  if (chainId !== CAPPED_TESTNET_CHAIN_ID) problems.push("CAPPED_CHAIN_ID");
  if (!isAddress(vault)) problems.push("CAPPED_VAULT_ADDRESS");
  const base = env.CAPPED_BASE_TOKEN?.trim() ?? "";
  if (!isAddress(base)) problems.push("CAPPED_BASE_TOKEN");
  const assets: Partial<Record<AssetId, Address>> = {};
  for (const pair of (env.CAPPED_ASSET_TOKENS ?? "").split(",").map((p) => p.trim()).filter(Boolean)) {
    const [id, token] = pair.split("=").map((p) => p.trim());
    const asset = ASSETS.find((a) => a.id === id);
    if (!asset || !token || !isAddress(token)) problems.push("CAPPED_ASSET_TOKENS");
    else assets[asset.id] = token;
  }
  if (Object.keys(assets).length === 0 && !problems.includes("CAPPED_ASSET_TOKENS")) problems.push("CAPPED_ASSET_TOKENS");
  const slippageBps = Number(env.CAPPED_SLIPPAGE_BPS?.trim() || 100);
  if (!Number.isInteger(slippageBps) || slippageBps < 1 || slippageBps > 1000) problems.push("CAPPED_SLIPPAGE_BPS");
  const rpcUrl = env.CAPPED_RPC_URL?.trim() || "https://rpc1testnet.qie.digital";
  if (!rpcUrl.startsWith("https://")) problems.push("CAPPED_RPC_URL");
  if (problems.length > 0) return { config: null, problems: [...new Set(problems)] };
  return { config: { chainId, vault: vault as Address, base: base as Address, assets, slippageBps, rpcUrl }, problems: [] };
}

/** Field for field the contract's REAL_ORDER_TYPEHASH (test/capped/propose.test.ts reads CappedVault.sol). */
export const REAL_ORDER_TYPES = {
  RealOrder: [
    { name: "account", type: "address" },
    { name: "tokenIn", type: "address" },
    { name: "tokenOut", type: "address" },
    { name: "amountIn", type: "uint256" },
    { name: "minOut", type: "uint256" },
    { name: "decisionId", type: "bytes32" },
    { name: "deadline", type: "uint64" },
  ],
} as const;

export interface RealOrder {
  account: Address;
  tokenIn: Address;
  tokenOut: Address;
  amountIn: bigint;
  minOut: bigint;
  decisionId: Hex;
  deadline: bigint;
}

/** What the proposer reads from testnet: the vault's books and the router's quote. */
export interface VaultReads {
  balanceOf(account: Address, token: Address): Promise<bigint>;
  capsActive(account: Address): Promise<boolean>;
  quote(amountIn: bigint, tokenIn: Address, tokenOut: Address): Promise<bigint>;
}

/** A gate-approved paper order, as `decisions.gate_result.orders` stores it (bps: BUY of cash, SELL of the holding). */
export interface PaperOrder {
  asset: number;
  buy: boolean;
  bps: number;
  orderId: Hex;
}

export type Proposal = { order: RealOrder; sig: Hex } | { skip: "unmapped_asset" | "no_caps" | "nothing_to_trade" | "no_quote" };

/**
 * The paper order's share of the account's vault balance, priced by the router's quote less the slippage.
 * `decisionId` is the paper orderId, so the vault's usedOrder lets one paper order run at most once.
 * The caps are the vault's to enforce; this only skips what would surely revert.
 */
export async function proposeRealOrder(
  cfg: CappedConfig,
  reads: VaultReads,
  runner: LocalAccount,
  account: Address,
  paper: PaperOrder,
  nowS: bigint,
): Promise<Proposal> {
  const id = ASSETS[paper.asset]?.id;
  const token = id && cfg.assets[id];
  if (!token) return { skip: "unmapped_asset" };
  if (!(await reads.capsActive(account))) return { skip: "no_caps" };
  const [tokenIn, tokenOut] = paper.buy ? [cfg.base, token] : [token, cfg.base];
  const amountIn = ((await reads.balanceOf(account, tokenIn)) * BigInt(paper.bps)) / BPS;
  if (amountIn === 0n) return { skip: "nothing_to_trade" };
  const minOut = ((await reads.quote(amountIn, tokenIn, tokenOut)) * (BPS - BigInt(cfg.slippageBps))) / BPS;
  if (minOut === 0n) return { skip: "no_quote" };
  const order: RealOrder = { account, tokenIn, tokenOut, amountIn, minOut, decisionId: paper.orderId, deadline: nowS + DEADLINE_S };
  const sig = await runner.signTypedData({
    domain: { name: "BotFolio CappedVault (testnet)", version: "1", chainId: cfg.chainId, verifyingContract: cfg.vault },
    types: REAL_ORDER_TYPES,
    primaryType: "RealOrder",
    message: order,
  });
  return { order, sig };
}
