import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { recoverTypedDataAddress, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { describe, expect, it, vi } from "vitest";
import { cappedConfig, proposeRealOrder, REAL_ORDER_TYPES, type CappedConfig, type VaultReads } from "../../src/capped/propose";
import { cappedRoutes } from "../../src/capped/route";
import { HealthState } from "../../src/health";
import { createWorkerServer } from "../../src/server";

const VAULT = `0x${"aa".repeat(20)}` as Address;
const BASE = `0x${"bb".repeat(20)}` as Address;
const GOLD = `0x${"cc".repeat(20)}` as Address;
const ALICE = `0x${"a1".repeat(20)}` as Address;
const ORDER_ID = `0x${"0d".repeat(32)}` as Hex;
// A throwaway test key (Anvil's well-known #1), never a real one.
const runner = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
const ENV = { CAPPED_VAULT_ADDRESS: VAULT, CAPPED_BASE_TOKEN: BASE, CAPPED_ASSET_TOKENS: `GOLD=${GOLD}` };
const cfg = cappedConfig(ENV).config as CappedConfig;

function reads(over: Partial<VaultReads> = {}): VaultReads {
  return {
    balanceOf: vi.fn(async (_a: Address, token: Address) => (token === BASE ? 10n * 10n ** 18n : 4n * 10n ** 18n)),
    capsActive: vi.fn(async () => true),
    quote: vi.fn(async (amountIn: bigint) => amountIn * 2n),
    ...over,
  };
}

describe("cappedConfig (#423)", () => {
  it("is off without a vault address, and testnet only", () => {
    expect(cappedConfig({})).toEqual({ config: null, problems: [] });
    expect(cfg).toMatchObject({ chainId: 1983, vault: VAULT, base: BASE, assets: { GOLD }, slippageBps: 100 });
    expect(cappedConfig({ ...ENV, CAPPED_CHAIN_ID: "1990" }).problems).toEqual(["CAPPED_CHAIN_ID"]);
    expect(cappedConfig({ ...ENV, CAPPED_ASSET_TOKENS: "DOGE=0x1" }).problems).toEqual(["CAPPED_ASSET_TOKENS"]);
    expect(cappedConfig({ ...ENV, CAPPED_SLIPPAGE_BPS: "5000", CAPPED_RPC_URL: "http://x" }).problems).toEqual(["CAPPED_SLIPPAGE_BPS", "CAPPED_RPC_URL"]);
  });
});

describe("proposeRealOrder (#423)", () => {
  it("spends the order's share of base cash on a buy, signed for this vault on chain 1983", async () => {
    const p = await proposeRealOrder(cfg, reads(), runner, ALICE, { asset: 4, buy: true, bps: 2500, orderId: ORDER_ID }, 1000n);
    if (!("order" in p)) throw new Error("expected an order");
    expect(p.order).toEqual({
      account: ALICE, tokenIn: BASE, tokenOut: GOLD, amountIn: 25n * 10n ** 17n, minOut: (5n * 10n ** 18n * 99n) / 100n,
      decisionId: ORDER_ID, deadline: 1600n,
    });
    const signer = await recoverTypedDataAddress({
      domain: { name: "BotFolio CappedVault (testnet)", version: "1", chainId: 1983, verifyingContract: VAULT },
      types: REAL_ORDER_TYPES, primaryType: "RealOrder", message: p.order, signature: p.sig,
    });
    expect(signer).toBe(runner.address);
  });

  it("sells the order's share of the holding back to base", async () => {
    const p = await proposeRealOrder(cfg, reads(), runner, ALICE, { asset: 4, buy: false, bps: 5000, orderId: ORDER_ID }, 0n);
    expect(p).toMatchObject({ order: { tokenIn: GOLD, tokenOut: BASE, amountIn: 2n * 10n ** 18n } });
  });

  it("skips what the vault would refuse", async () => {
    const paper = { asset: 4, buy: true, bps: 2500, orderId: ORDER_ID };
    expect(await proposeRealOrder(cfg, reads(), runner, ALICE, { ...paper, asset: 0 }, 0n)).toEqual({ skip: "unmapped_asset" });
    expect(await proposeRealOrder(cfg, reads({ capsActive: async () => false }), runner, ALICE, paper, 0n)).toEqual({ skip: "no_caps" });
    expect(await proposeRealOrder(cfg, reads({ balanceOf: async () => 0n }), runner, ALICE, paper, 0n)).toEqual({ skip: "nothing_to_trade" });
    expect(await proposeRealOrder(cfg, reads({ quote: async () => 0n }), runner, ALICE, paper, 0n)).toEqual({ skip: "no_quote" });
  });

  it("types and domain match CappedVault.sol", () => {
    const sol = readFileSync(new URL("../../../../packages/contracts/src/CappedVault.sol", import.meta.url), "utf8");
    const encoded = `RealOrder(${REAL_ORDER_TYPES.RealOrder.map((f) => `${f.type} ${f.name}`).join(",")})`;
    expect(sol).toContain(`"${encoded}"`);
    expect(sol).toContain('EIP712("BotFolio CappedVault (testnet)", "1")');
  });
});

describe("GET /capped/propose (#423)", () => {
  async function serve(source: Parameters<typeof cappedRoutes>[0]["source"]) {
    const server = createWorkerServer({ health: new HealthState({ provider: "fake", capUsd: null }), routes: cappedRoutes({ source, origins: new Set(), clientIp: () => "1.2.3.4" }) });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/capped/propose`;
    return { base, close: () => new Promise<void>((done) => server.close(() => done())) };
  }
  const DECISION = "11111111-2222-3333-4444-555555555555";
  const db = (owner = ALICE.toLowerCase()) => ({
    query: vi.fn(async () => ({ rows: [{ owner, gate: { orders: [{ asset: 4, buy: true, bps: 2500, orderId: ORDER_ID }] } }] })),
  });

  it("is 503 when switched off", async () => {
    const s = await serve(null);
    expect((await fetch(`${s.base}?decision=${DECISION}&account=${ALICE}`)).status).toBe(503);
    await s.close();
  });

  it("signs the owner's orders and refuses anyone else", async () => {
    const s = await serve({ db: db() as never, cfg, runner, reads: reads() });
    const ok = (await (await fetch(`${s.base}?decision=${DECISION}&account=${ALICE}`)).json()) as { chainId: number; proposals: { order: { amountIn: string } }[] };
    expect(ok.chainId).toBe(1983);
    expect(ok.proposals[0]!.order.amountIn).toBe((25n * 10n ** 17n).toString());
    expect((await fetch(`${s.base}?decision=${DECISION}&account=0x${"b2".repeat(20)}`)).status).toBe(403);
    expect((await fetch(`${s.base}?decision=nope&account=${ALICE}`)).status).toBe(400);
    await s.close();
  });
});
