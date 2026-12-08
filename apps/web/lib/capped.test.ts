import { describe, expect, it, vi } from "vitest";
import { cappedVaultAddress, vaultRecord } from "./capped";

const VAULT = `0x${"aa".repeat(20)}` as const;
const A = `0x${"a1".repeat(20)}` as const;

function fakeClient(chainId = 1983) {
  return {
    getChainId: vi.fn(async () => chainId),
    readContract: vi.fn(async ({ functionName }: { functionName: string }) => (functionName === "paused" ? false : 10n ** 20n)),
    getBlockNumber: vi.fn(async () => 7_000n),
    getLogs: vi.fn(async ({ fromBlock }: { fromBlock: bigint }) =>
      fromBlock === 2_001n
        ? [
            { eventName: "Deposited", args: { account: A, amount: 3n * 10n ** 18n }, blockNumber: 6_000n, transactionHash: "0x01" },
            { eventName: "Swapped", args: { account: A, amountIn: 10n ** 18n, amountOut: 2n * 10n ** 18n }, blockNumber: 6_500n, transactionHash: "0x02" },
          ]
        : [],
    ),
  };
}

describe("testnet vault record (#423)", () => {
  it("is off without a vault address", () => {
    expect(cappedVaultAddress(undefined)).toBeNull();
    expect(cappedVaultAddress("nope")).toBeNull();
    expect(cappedVaultAddress(VAULT)).toBe(VAULT);
  });

  it("reads caps and events newest first, testnet only", async () => {
    const r = await vaultRecord(VAULT, fakeClient() as never);
    expect(r).toMatchObject({ accountCap: 10n ** 20n, paused: false });
    expect(r!.events.map((e) => [e.kind, e.amounts])).toEqual([
      ["Swapped", [10n ** 18n, 2n * 10n ** 18n]],
      ["Deposited", [3n * 10n ** 18n]],
    ]);
    expect(await vaultRecord(VAULT, fakeClient(1990) as never)).toBeNull();
  });
});
