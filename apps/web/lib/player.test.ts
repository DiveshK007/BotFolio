import { describe, expect, it, vi } from "vitest";
import { fetchPlayer, parsePlayer } from "./player";

const W = `0x${"ab".repeat(20)}`;
const body = {
  ok: true,
  player: {
    wallet: W.toUpperCase().replace("0X", "0x"),
    qie_name: "alice.qie",
    first_seen: "2026-11-22T10:00:00.000Z",
    actions: 3,
    team: false,
    bots: [
      { id: "7", name: "Gold Bug", emoji: "🪙", status: "active", created_at: "2026-11-22T10:00:00.000Z" },
      { id: "7; drop", name: "x", emoji: "x", status: "active" },
      null,
    ],
  },
};

describe("parsePlayer (#422)", () => {
  it("keeps a well-formed player, lowercases the wallet and drops bad bots", () => {
    const p = parsePlayer(body)!;
    expect(p.wallet).toBe(W);
    expect(p.bots.map((b) => b.id)).toEqual(["7"]);
    expect(p).toMatchObject({ qie_name: "alice.qie", actions: 3, team: false });
  });

  it("rejects a broken answer", () => {
    expect(parsePlayer(null)).toBeNull();
    expect(parsePlayer({ ...body, ok: false })).toBeNull();
    expect(parsePlayer({ ok: true, player: { ...body.player, wallet: "nope" } })).toBeNull();
    expect(parsePlayer({ ok: true, player: { ...body.player, actions: "3" } })).toBeNull();
  });
});

describe("fetchPlayer", () => {
  const res = (status: number, json: unknown = body) => vi.fn<typeof fetch>(async () => new Response(JSON.stringify(json), { status }));

  it("maps the worker's answers", async () => {
    expect(await fetchPlayer(W, "https://w.example", res(200))).toMatchObject({ kind: "ok", player: { wallet: W } });
    expect(await fetchPlayer(W, "https://w.example", res(404))).toEqual({ kind: "not_found" });
    expect(await fetchPlayer(W, "https://w.example", res(503))).toEqual({ kind: "not_live" });
    expect(await fetchPlayer(W, "https://w.example", res(429))).toEqual({ kind: "busy" });
    expect(await fetchPlayer(W, "https://w.example", res(200, { ok: true }))).toEqual({ kind: "error" });
    expect(await fetchPlayer(W, null)).toEqual({ kind: "not_live" });
    expect(await fetchPlayer("nope", "https://w.example")).toEqual({ kind: "not_found" });
  });

  it("asks for the lowercased wallet", async () => {
    const f = res(200);
    await fetchPlayer(W.toUpperCase().replace("0X", "0x"), "https://w.example", f);
    expect(f.mock.calls[0]![0]).toBe(`https://w.example/player?wallet=${W}`);
  });
});
