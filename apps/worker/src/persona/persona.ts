import { LlmError, type LlmClient, type LlmConfig, type LlmUsage } from "@botfolio/llm";
import type { Hex } from "viem";
import { hashJson } from "../canonical";
import { bannedRules, type BannedRule } from "../text/content-filter";
import { containsUrl, stripUrls } from "../text/urls";
import { personaPrompt } from "./prompt";
import { LIMITS, PERSONA_SCHEMA, type PersonaOutput } from "./schema";

/**
 * Cap on the user's sentence, the same 160 as SENTENCE_MAX in apps/web/lib/sentence.ts and counted the same
 * way (`String.length`). UNVERIFIED as a product decision: SPEC §11 asks for a cap but gives no number.
 */
export const MAX_SENTENCE_CHARS = 160;

/**
 * `personaHash` (BotRegistry.createBot) = keccak256 of the UTF-8 bytes of this object's canonical JSON (#219):
 * exactly the four keys emoji, name, persona, rules, sorted by key, no whitespace, strings escaped as
 * JSON.stringify does (non-ASCII such as the emoji stays as raw UTF-8, not \u escapes). The text is the sanitised
 * text the app shows. Example: {"emoji":"🐺","name":"AlphaWolf","persona":"Bold.","rules":"Buys strength."}.
 * A test pins this, so an app or a judge can recompute the hash the owner signed.
 */
export interface Persona {
  name: string;
  emoji: string;
  persona: string;
  rules: string;
}

export interface BotLimits {
  maxPerCoinBps: number;
  maxTradesPerDay: number;
}

export interface PersonaFlag {
  field: keyof Persona;
  rule: BannedRule | "not_an_emoji" | "empty";
}

export interface PersonaCallLog {
  promptVersion: string;
  promptHash: Hex;
  model: string;
  temperature: number | undefined;
  raw: string | null;
  usage: LlmUsage | null;
  attempts: number | null;
}

export type PersonaResult =
  | { status: "ok"; persona: Persona; personaHash: Hex; limits: BotLimits; flags: PersonaFlag[]; log: PersonaCallLog }
  | { status: "invalid"; error: string; log: PersonaCallLog };

/** `personaPromptVersion` comes from PERSONA_PROMPT_VERSION; unset means persona-v1. */
export type PersonaConfig = Pick<LlmConfig, "models" | "temperature" | "timeoutMs"> & { personaPromptVersion?: string };

export interface PersonaCallOptions {
  llm: LlmClient;
  config: PersonaConfig;
  sentence: string;
}

/** One sentence → persona + slider defaults (SPEC §2.1, §6.3). */
export async function createPersona({ llm, config, sentence }: PersonaCallOptions): Promise<PersonaResult> {
  const model = config.models.persona;
  const prompt = personaPrompt(config.personaPromptVersion);
  const log: PersonaCallLog = {
    promptVersion: prompt.version,
    promptHash: prompt.hash,
    model,
    temperature: config.temperature,
    raw: null,
    usage: null,
    attempts: null,
  };

  const cleaned = cleanSentence(sentence);
  if (!cleaned) return { status: "invalid", error: "empty sentence", log };

  try {
    const res = await llm.complete<PersonaOutput>({
      system: prompt.system,
      input: { sentence: cleaned },
      schema: PERSONA_SCHEMA,
      schemaName: "persona_v1",
      model,
      temperature: config.temperature,
      timeoutMs: config.timeoutMs,
    });
    const { persona, flags } = sanitizePersona(res.output);
    return {
      status: "ok",
      persona,
      personaHash: hashJson(persona),
      limits: clampLimits({
        maxPerCoinBps: res.output.max_per_coin_pct * 100,
        maxTradesPerDay: res.output.max_trades_per_day,
      }),
      flags,
      log: { ...log, model: res.model, temperature: res.temperature, raw: res.raw, usage: res.usage, attempts: res.attempts },
    };
  } catch (e) {
    if (!(e instanceof LlmError)) throw e;
    return { status: "invalid", error: `${e.kind}: ${e.message}`, log: { ...log, raw: e.raw ?? null } };
  }
}

export function cleanSentence(sentence: string): string {
  // The slice only bounds the regex work on a hostile, huge input.
  const text = oneLine(stripUrls(sentence.slice(0, 2000)));
  // Don't leave half an emoji at the cut.
  return text.slice(0, MAX_SENTENCE_CHARS).replace(/[\uD800-\uDBFF]$/, "").trim();
}

/** The same bounds `BotRegistry` enforces. Use it for user slider edits too. */
export function clampLimits(limits: BotLimits): BotLimits {
  const { perCoinBps: coin, tradesPerDay: trades } = LIMITS;
  return {
    maxPerCoinBps: clamp(Math.round(limits.maxPerCoinBps / coin.step) * coin.step, coin.min, coin.max),
    maxTradesPerDay: clamp(Math.round(limits.maxTradesPerDay), trades.min, trades.max),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Number.isNaN(value) ? min : Math.min(max, Math.max(min, value));
}

const NEUTRAL: Persona = {
  name: "Rookie Bot",
  emoji: "🤖",
  persona: "A calm bot still finding its style.",
  rules: "Trades carefully inside the limits on its card.",
};

/**
 * What the schema can't express: no URLs, no banned content (SPEC §11), one emoji, not blank. URLs are cut
 * out; a field with banned content is replaced whole. Everything changed is flagged.
 */
export function sanitizePersona(output: Persona): { persona: Persona; flags: PersonaFlag[] } {
  const flags: PersonaFlag[] = [];
  const persona = { ...NEUTRAL };

  for (const field of ["name", "persona", "rules"] as const) {
    let text = oneLine(output[field]);
    if (containsUrl(text)) {
      flags.push({ field, rule: "url" });
      text = oneLine(stripUrls(text));
    }
    const banned = bannedRules(text);
    for (const rule of banned) flags.push({ field, rule });
    if (banned.length > 0) continue;

    if (text) persona[field] = text;
    else flags.push({ field, rule: "empty" });
  }

  if (isOneEmoji(output.emoji.trim())) persona.emoji = output.emoji.trim();
  else flags.push({ field: "emoji", rule: "not_an_emoji" });

  return { persona, flags };
}

function oneLine(text: string): string {
  return text.replace(/[\p{Cc}\s]+/gu, " ").trim();
}

function isOneEmoji(text: string): boolean {
  // Length bound: a single grapheme can carry any number of combining marks.
  if ([...text].length > 12 || !/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(text)) return false;
  return [...new Intl.Segmenter().segment(text)].length === 1;
}
