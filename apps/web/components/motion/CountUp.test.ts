import { describe, expect, it } from "vitest";
import { formatCountValue } from "./CountUp";

describe("formatCountValue", () => {
  it("groups thousands and fixes decimals", () => {
    expect(formatCountValue(1234.5, { decimals: 1 })).toBe("1,234.5");
    expect(formatCountValue(1234.5)).toBe("1,235");
    expect(formatCountValue(0)).toBe("0");
  });

  it("adds prefix and suffix around the number", () => {
    expect(formatCountValue(12, { prefix: "$", suffix: " pts", decimals: 2 })).toBe("$12.00 pts");
  });
});
