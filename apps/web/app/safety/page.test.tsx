import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ASSETS, RELAY_ALLOWLIST, RELAY_LIMITS } from "@botfolio/shared";
import { PER_COIN_PCT, TRADES_PER_DAY } from "@/lib/persona";
import SafetyPage from "./page";

// The page promises numbers that live in the contracts and the worker. Read them from source so the copy can't drift.
const source = (path: string) => readFileSync(new URL(`../../../../${path}`, import.meta.url), "utf8");
const num = (text: string, pattern: RegExp) => Number(text.match(pattern)?.[1]);

const registry = source("packages/contracts/src/BotRegistry.sol");
const config = source("apps/worker/src/config.ts");
const schema = source("apps/worker/src/decision/schema.ts");
const limits = source("apps/worker/src/relay/limits.ts");
const html = renderToStaticMarkup(createElement(SafetyPage));

describe("/safety (#414)", () => {
  it("states the per-coin cap and daily trades the contracts enforce", () => {
    expect(PER_COIN_PCT.min * 100).toBe(num(registry, /MIN_PER_COIN_BPS = (\d+)/));
    expect(PER_COIN_PCT.max * 100).toBe(num(registry, /MAX_PER_COIN_BPS = (\d+)/));
    expect(TRADES_PER_DAY.max).toBe(num(registry, /MAX_TRADES_PER_DAY = (\d+)/));
    expect(html).toContain("(10% to 50%)");
    expect(html).toContain("(1 to 8 a day)");
  });

  it("matches the worker's schema, big-move defaults and relay limits", () => {
    expect(num(schema, /maxItems: (\d+)/)).toBe(3);
    expect(html).toContain("at most 3 actions");
    expect(num(config, /"BIG_MOVE_BUY_WEIGHT_BPS", (\d+)/)).toBe(3000);
    expect(num(config, /"BIG_MOVE_SELL_BPS", (\d+)/)).toBe(5000);
    expect(num(config, /"BIG_MOVE_TTL_MIN", (\d+)/)).toBe(120);
    expect(html).toContain("30% or more");
    expect(html).toContain("half a holding or more");
    expect(html).toContain("up to 2 hours");
    expect(RELAY_ALLOWLIST).toHaveLength(8);
    expect(RELAY_LIMITS.value).toBe(0n);
    expect(num(limits, /RELAY_MAX_PER_USER_PER_DAY", fallback: (\d+)/)).toBe(30);
    expect(html).toContain("only 8 kinds of action");
    expect(html).toContain("at most 30 a day per wallet");
  });

  it("names the five assets and the oracle's stale limits", () => {
    expect(ASSETS.map((a) => a.label)).toEqual(["Bitcoin", "Ethereum", "Solana", "XRP", "Gold"]);
    expect(html).toContain("Bitcoin, Ethereum, Solana, XRP and Gold");
    expect(ASSETS.filter((a) => a.id !== "GOLD").every((a) => a.maxAgeSeconds === 30 * 60)).toBe(true);
    expect(ASSETS.find((a) => a.id === "GOLD")?.maxAgeSeconds).toBe(6 * 3600);
    expect(html).toContain("crypto older than 30 minutes, Gold older than 6 hours");
  });

  it("keeps the wording rules and says the filter isn't perfect", () => {
    expect(html).toContain("QIE&#x27;s official mainnet oracle");
    expect(html).toContain("it will miss things");
    expect(html).not.toMatch(/trustless|decentrali[sz]ed/i);
  });
});
