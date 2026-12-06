import { ClayPet } from "@/components/site/ClayPet";
import type { Persona } from "@/lib/persona";
import { CARD, SECTION_TITLE } from "./controls";

/**
 * The bot card (SPEC §2.1 step 3). Everything here is untrusted (#159): JSX text only, no links, no HTML.
 * <bdi> stops right-to-left characters in a name from reordering the text around it.
 */
export function PersonaCard({ persona, dnaSeed }: { persona: Persona; dnaSeed?: string }) {
  return (
    <section aria-label="Your bot" className={CARD}>
      <div className="flex items-center gap-4">
        <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-r2 border border-line bg-surface-2">
          <ClayPet size={52} seed={dnaSeed ?? persona.name} hint={`${persona.name} ${persona.persona}`} />
        </span>
        <h2 className={`${SECTION_TITLE} min-w-0 [overflow-wrap:anywhere]`}>
          <bdi>{persona.name}</bdi>
        </h2>
      </div>
      <p className="mt-1 [overflow-wrap:anywhere]">
        <bdi>{persona.persona}</bdi>
      </p>
      <h3 className="mt-2 font-mono text-xs text-muted">How it trades</h3>
      <p className="text-sm [overflow-wrap:anywhere]">
        <bdi>{persona.rules}</bdi>
      </p>
    </section>
  );
}
