import { describe, expect, it } from "vitest";
import { assetFocus } from "./focus";

describe("assetFocus", () => {
  it("picks the strand for the asset named in the sentence", () => {
    expect(assetFocus("Careful like my dad, loves gold")).toBe("GOLD");
    expect(assetFocus("Buy bitcoin on dips")).toBe("BTC");
    expect(assetFocus("solana to the moon")).toBe("SOL");
  });

  it("uses the asset mentioned first and ignores words that only contain a ticker", () => {
    expect(assetFocus("ETH then BTC")).toBe("ETH");
    expect(assetFocus("sold my etherealness")).toBeNull();
    expect(assetFocus("no asset here")).toBeNull();
  });
});
