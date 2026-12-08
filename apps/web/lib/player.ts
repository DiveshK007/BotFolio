/**
 * Server-side read of a player from the worker's public GET /player (#422). The .qie name, bot names and emojis
 * are untrusted text: render them as JSX text only, never as HTML, a link or metadata (#159).
 */
import { workerBase } from "./config";
import { isAddress } from "./format";

export interface Player {
  wallet: string;
  qie_name: string | null;
  first_seen: string | null;
  actions: number;
  team: boolean;
  bots: { id: string; name: string; emoji: string; status: string; created_at: string }[];
}
export type PlayerResult = { kind: "ok"; player: Player } | { kind: "not_found" | "not_live" | "busy" | "error" };

const TIMEOUT_MS = 8_000;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function parsePlayer(body: unknown): Player | null {
  if (!isObj(body) || body.ok !== true || !isObj(body.player)) return null;
  const p = body.player;
  if (typeof p.wallet !== "string" || !isAddress(p.wallet) || !Number.isSafeInteger(p.actions) || !Array.isArray(p.bots)) return null;
  return {
    wallet: p.wallet.toLowerCase(),
    qie_name: typeof p.qie_name === "string" ? p.qie_name : null,
    first_seen: typeof p.first_seen === "string" && !Number.isNaN(Date.parse(p.first_seen)) ? p.first_seen : null,
    actions: p.actions as number,
    team: p.team === true,
    bots: (p.bots as unknown[]).filter(
      (b): b is Player["bots"][number] =>
        isObj(b) && typeof b.id === "string" && /^[1-9]\d{0,19}$/.test(b.id) && typeof b.name === "string" && typeof b.emoji === "string" && typeof b.status === "string",
    ),
  };
}

/** Same failure kinds as fetchBotPage: no worker URL or 503 → not live, 404 → not found, 429 → busy. */
export async function fetchPlayer(
  wallet: string,
  base: string | null = workerBase(process.env.NEXT_PUBLIC_RELAY_URL),
  fetchImpl: typeof fetch = fetch,
): Promise<PlayerResult> {
  if (!isAddress(wallet)) return { kind: "not_found" };
  if (!base) return { kind: "not_live" };
  try {
    const res = await fetchImpl(`${base}/player?wallet=${wallet.toLowerCase()}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      next: { revalidate: 60 },
    } as RequestInit);
    if (res.status === 404) return { kind: "not_found" };
    if (res.status === 503) return { kind: "not_live" };
    if (res.status === 429) return { kind: "busy" };
    if (!res.ok) return { kind: "error" };
    const player = parsePlayer(await res.json());
    return player ? { kind: "ok", player } : { kind: "error" };
  } catch {
    return { kind: "error" };
  }
}
