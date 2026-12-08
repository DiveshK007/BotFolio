/**
 * The testnet CappedVault prototype's public record (#416, #423 A6–A7), read straight from QIE testnet logs:
 * no database, so nothing touches the frozen schema. Off unless NEXT_PUBLIC_CAPPED_VAULT_ADDRESS is set.
 * Testnet tokens only, with no value. Linked from no page (docs/real-trading-path.md).
 */
import { createPublicClient, http, parseAbi, parseAbiItem, type Address, type Hex } from "viem";
import { isAddress } from "./format";

export const CAPPED_TESTNET_CHAIN_ID = 1983;
const RPC = "https://rpc1testnet.qie.digital";
/** shortcut: the last 50k blocks only (about 1.5 days at QIE's ~2.5 s blocks); page by block range if it ever needs more. */
const LOOKBACK = 50_000n;
const STEP = 5_000n;

const VAULT_ABI = parseAbi([
  "function ACCOUNT_CAP() view returns (uint256)",
  "function GLOBAL_CAP() view returns (uint256)",
  "function paused() view returns (bool)",
]);
const EVENTS = [
  parseAbiItem("event Deposited(address indexed account, address indexed from, uint256 amount)"),
  parseAbiItem("event Withdrawn(address indexed account, address indexed token, uint256 amount)"),
  parseAbiItem(
    "event Swapped(address indexed account, bytes32 indexed orderId, bytes32 decisionId, address tokenIn, address tokenOut, uint256 amountIn, uint256 amountOut)",
  ),
] as const;

export interface VaultEvent {
  kind: "Deposited" | "Withdrawn" | "Swapped";
  account: Address;
  block: bigint;
  tx: Hex;
  /** Deposited/Withdrawn: the amount. Swapped: amountIn → amountOut. */
  amounts: bigint[];
}
export interface VaultRecord {
  vault: Address;
  accountCap: bigint;
  globalCap: bigint;
  paused: boolean;
  events: VaultEvent[];
}

export function cappedVaultAddress(raw = process.env.NEXT_PUBLIC_CAPPED_VAULT_ADDRESS): Address | null {
  const v = raw?.trim() ?? "";
  return isAddress(v) ? v : null;
}

const client = () =>
  createPublicClient({
    chain: { id: CAPPED_TESTNET_CHAIN_ID, name: "QIE testnet", nativeCurrency: { name: "QIE", symbol: "QIE", decimals: 18 }, rpcUrls: { default: { http: [RPC] } } },
    transport: http(RPC, { timeout: 8_000, retryCount: 0 }),
  });

/** Newest first. null = the testnet didn't answer. */
export async function vaultRecord(vault: Address, c = client()): Promise<VaultRecord | null> {
  try {
    if ((await c.getChainId()) !== CAPPED_TESTNET_CHAIN_ID) return null;
    const [accountCap, globalCap, paused, head] = await Promise.all([
      c.readContract({ address: vault, abi: VAULT_ABI, functionName: "ACCOUNT_CAP" }),
      c.readContract({ address: vault, abi: VAULT_ABI, functionName: "GLOBAL_CAP" }),
      c.readContract({ address: vault, abi: VAULT_ABI, functionName: "paused" }),
      c.getBlockNumber(),
    ]);
    const events: VaultEvent[] = [];
    for (let to = head; to > head - LOOKBACK && to > 0n; to -= STEP) {
      const from = to >= STEP ? to - STEP + 1n : 0n;
      const logs = await c.getLogs({ address: vault, events: EVENTS, fromBlock: from, toBlock: to });
      for (const l of logs) {
        const a = l.args as Record<string, unknown>;
        const amounts = l.eventName === "Swapped" ? [a.amountIn as bigint, a.amountOut as bigint] : [a.amount as bigint];
        events.push({ kind: l.eventName, account: a.account as Address, block: l.blockNumber, tx: l.transactionHash, amounts });
      }
    }
    events.sort((x, y) => (x.block === y.block ? 0 : x.block > y.block ? -1 : 1));
    return { vault, accountCap, globalCap, paused, events };
  } catch {
    return null;
  }
}
