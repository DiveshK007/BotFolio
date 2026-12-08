import { describe, expect, it } from "vitest";
import { canonicalJson, hashJson } from "../../src/canonical";
import { publicJson } from "../../src/decisions/json";
import { storeGateInput } from "../../src/decisions/replay";
import { gate } from "../../src/gate/gate";
import { verifyOffline } from "../../src/season/verify";
import { buy, decision, gateInput } from "../helpers/fixtures";

const input = gateInput();
const file = (raw: unknown, result: unknown) => {
  const line = {
    type: "decision", id: "d1", bot_id: "7", input: {}, input_hash: hashJson({}), raw_output: raw,
    output_hash: raw === null ? null : hashJson(raw), gate_result: { ...(result as object), replay: { input: storeGateInput(input) } }, trades: [],
  };
  return `${canonicalJson({ type: "season" })}\n${canonicalJson(publicJson(line))}\n`;
};
const gated = (output: unknown) => publicJson(gate(input, output, "r"));

describe("verifyOffline: a model output the LLM client threw out (#413)", () => {
  it("replays it as no output, the way the runner gated it", () => {
    // S4's bot 7, 09:00 IST Dec 5: raw text came back, the client rejected it, the runner gated null.
    expect(verifyOffline(file("{\"actions\": [", gated(null))).findings).toEqual([]);
    expect(verifyOffline(file({ ...decision(buy("BTC", 5)), extra: 1 }, gated(null))).findings).toEqual([]);
  });

  it("still replays a normal decision from its logged output", () => {
    const out = decision(buy("BTC", 5));
    expect(verifyOffline(file(out, gated(out))).findings).toEqual([]);
  });

  it("never lets 'no output' explain orders, or a result neither output gives", () => {
    const out = decision(buy("BTC", 5));
    const traded = gated(out) as { status: string };
    expect(traded.status).not.toBe("invalid");
    expect(verifyOffline(file(null, traded)).findings).toHaveLength(1);
    const tampered = { ...(gated(null) as object), errors: ["something else"] };
    expect(verifyOffline(file("{", tampered)).findings.map((f) => f.what)).toEqual(["decision d1: gate() gives a different result"]);
  });
});
