import { describe, expect, it } from "vitest";
import { filterCommands, type Command } from "./CommandMenu";

const c = (id: string, label: string, hint: string, keywords?: string): Command => ({ id, group: "Pages", label, hint, keywords, run: () => {} });
const items = [c("a", "Arena", "/#arena", "race"), c("l", "Leaderboards", "/leaderboards"), c("p", "Proof", "/proof", "oracle verify")];

describe("filterCommands", () => {
  it("returns everything for an empty or blank query", () => {
    expect(filterCommands(items, "")).toHaveLength(3);
    expect(filterCommands(items, "   ")).toHaveLength(3);
  });

  it("matches label, path and keywords case-insensitively and keeps order", () => {
    expect(filterCommands(items, "LEAD").map((i) => i.id)).toEqual(["l"]);
    expect(filterCommands(items, "/proof").map((i) => i.id)).toEqual(["p"]);
    expect(filterCommands(items, "verify").map((i) => i.id)).toEqual(["p"]);
    expect(filterCommands(items, "r").map((i) => i.id)).toEqual(["a", "l", "p"]);
  });

  it("returns nothing when no item matches", () => {
    expect(filterCommands(items, "zzz")).toEqual([]);
  });
});
