import { describe, expect, it, vi } from "vitest";
import { loadWorkerConfig } from "../../src/config";
import { HealthState } from "../../src/health";
import { setUpPersona } from "../../src/persona/setup";

describe("setUpPersona", () => {
  it("PERSONA_DISABLED=true switches it off even when fully configured", () => {
    const env = { PERSONA_DISABLED: "true", DATABASE_URL: "postgres://u:p@localhost:5432/db", LLM_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "sk-test" };
    const persona = setUpPersona({ env, cfg: loadWorkerConfig(env), health: new HealthState({ provider: "anthropic", capUsd: 4 }), log: vi.fn() });
    expect(persona.service).toBeNull();
    expect(persona.problems).toEqual(["PERSONA_DISABLED"]);
  });

  it("an unknown PERSONA_PROMPT_VERSION is a config problem, persona-v2 is fine (#421)", async () => {
    const base = { DATABASE_URL: "postgres://u:p@localhost:5432/db", LLM_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "sk-test" };
    const make = (env: Record<string, string>) =>
      setUpPersona({ env, cfg: loadWorkerConfig(env), health: new HealthState({ provider: "anthropic", capUsd: 4 }), log: vi.fn() });
    expect(make({ ...base, PERSONA_PROMPT_VERSION: "persona-v9" }).problems).toEqual(["PERSONA_PROMPT_VERSION"]);
    const v2 = make({ ...base, PERSONA_PROMPT_VERSION: "persona-v2" });
    expect(v2.service?.config.personaPromptVersion).toBe("persona-v2");
    await v2.stop();
  });
});
