import type { PGlite } from "@electric-sql/pglite";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { HealthState } from "../../src/health";
import type { Queryable } from "../../src/scheduler/db";
import { createWorkerServer } from "../../src/server";
import { player, playerRoutes } from "../../src/stats/player";
import { testDb } from "../decisions/helpers";

// testDb: bots 7 and 8, owned by 0x…07 (A) and 0x…08 (B), both still optimistic (no created_tx).
const A = `0x${"7".padStart(40, "0")}`;
const B = `0x${"8".padStart(40, "0")}`;
const tx = (n: number) => `0x${n.toString(16).padStart(64, "0")}`;

let pg: PGlite;
let db: Queryable;
let server: Server | undefined;

beforeEach(async () => {
  ({ pg, db } = await testDb());
  await pg.exec(`
    update bots set created_tx = '${tx(1)}', created_at = '2026-11-22T10:00:00Z' where id = 7;
    insert into qie_names (wallet_address, qie_name) values ('${A}', 'alice.qie');
  `);
}, 30_000);

afterEach(async () => {
  if (server) await new Promise<void>((done) => server!.close(() => done()));
  server = undefined;
  await pg.close();
});

describe("player (#422)", () => {
  it("gives the .qie name, first user-signed action and indexed bots", async () => {
    expect(await player(db, A, [])).toEqual({
      wallet: A,
      qie_name: "alice.qie",
      first_seen: "2026-11-22T10:00:00.000Z",
      actions: 1,
      team: false,
      bots: [{ id: "7", name: expect.any(String), emoji: expect.any(String), status: "active", created_at: "2026-11-22T10:00:00.000Z" }],
    });
    expect((await player(db, A, [A.toUpperCase()]))!.team).toBe(true);
  });

  it("is null for a wallet with only an optimistic bot, or none", async () => {
    expect(await player(db, B, [])).toBeNull();
    expect(await player(db, `0x${"1".repeat(40)}`, [])).toBeNull();
  });

  it("GET /player checks the address and answers 404 for an unknown wallet", async () => {
    server = createWorkerServer({
      health: new HealthState({ provider: "fake", capUsd: null }),
      routes: playerRoutes({ db, origins: new Set(), clientIp: () => "1.2.3.4" }),
    });
    await new Promise<void>((done) => server!.listen(0, "127.0.0.1", done));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/player`;
    const ok = (await (await fetch(`${base}?wallet=${A.toUpperCase().replace("0X", "0x")}`)).json()) as { player: { wallet: string } };
    expect(ok.player.wallet).toBe(A);
    expect((await fetch(`${base}?wallet=nope`)).status).toBe(400);
    expect((await fetch(`${base}?wallet=${B}`)).status).toBe(404);
  });
});
