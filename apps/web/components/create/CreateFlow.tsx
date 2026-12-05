"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Hex } from "viem";
import { SentenceForm } from "@/components/landing/SentenceForm";
import { DnaBot } from "@/components/site/DnaBot";
import { petFor, speechFor } from "@/components/three/stage/logic";
import { ExplorerLink } from "@/components/ui/ExplorerLink";
import { useMotionOK } from "@/components/motion/useMotionOK";
import { getCreateConfig } from "@/lib/config";
import type { LaunchStep } from "@/lib/create-bot";
import { sentenceSeed } from "@/lib/dna";
import { readDraft, subscribeDraft, takePendingChallenge } from "@/lib/draft";
import { FlowError, userMessage } from "@/lib/errors";
import type { BotLimits, PersonaDraft } from "@/lib/persona";
import { checkSentence } from "@/lib/sentence";
import { getQieWallet, getWallet, type WalletSession } from "@/lib/wallet";
import { requestPersona } from "@/lib/worker";
import { DebutWait } from "./DebutWait";
import { LimitSliders } from "./LimitSliders";
import { PersonaCard } from "./PersonaCard";
import { SignInStep, type SignInKind } from "./SignInStep";
import { CARD, ErrorNote, fadeProps, PAGE_TITLE, PRIMARY_LINK, PrimaryButton, TEXT_ACTION } from "./controls";

/**
 * S2 (SPEC §2.1 steps 2–4):
 *
 *   signin → persona → review → launching → confirming → done
 *     ↓         ↺         ↑ any launch failure   ↺ still unconfirmed: check the same tx again
 *   has_bot (botOf ≠ 0: no persona call)
 *
 * "done" is only reachable from a verified on-chain receipt.
 */
type Phase =
  | { name: "signin"; busy: SignInKind | null }
  | { name: "persona"; busy: boolean }
  | { name: "review" }
  | { name: "launching"; step: LaunchStep }
  | { name: "confirming"; busy: boolean; txHash: Hex }
  /** challenge: the short code of a challenge link they came from (#85); they go back there to accept. */
  | { name: "done"; botId: bigint; txHash: Hex; challenge: string | null }
  /** This wallet already has a bot (one per wallet), found right after sign-in. */
  | { name: "has_bot"; botId: bigint; challenge: string | null };

const STEP_TEXT: Record<LaunchStep, string> = {
  checking: "Checking QIE…",
  signing: "Confirm the signature…",
  relaying: "Launching. We pay the gas…",
};

const STEPS = ["Sign in", "Meet your bot", "Launch"] as const;

const SLOW_PERSONA_MS = 5_000; // SPEC §2.1 target for the persona call

/** The worker no longer accepts this sign-in (expired, or signed out elsewhere): sign in again, keep the card. */
const needsSignIn = (e: unknown) => e instanceof FlowError && (e.code === "SIGNED_OUT" || e.code === "UNAUTHORIZED");

// sessionStorage is browser-only; the server render has no draft.
const noDraftOnServer = () => undefined;

/** The three steps as one mono line under the title; the current one is ink with a dot (not colour alone). */
function StepRail({ current }: { current: number }) {
  return (
    <ol aria-label="Progress" className="flex flex-wrap gap-x-6 gap-y-1 font-mono text-xs uppercase tracking-[.06em] text-muted">
      {STEPS.map((label, i) => (
        <li key={label} aria-current={i === current ? "step" : undefined} className={`inline-flex items-center gap-2 ${i === current ? "text-ink" : ""}`}>
          {i === current && <span aria-hidden="true" className="size-1.5 rounded-full bg-ink" />}
          <span className="tabular-nums">0{i + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}

/**
 * The pet this sentence makes: the same seed and look the hero stage drops in (petFor), so /create stays in the pet
 * world. It morphs 420 ms after the last key, like the hero, so it doesn't flicker on every letter. Decorative.
 */
function LivePet({ text }: { text: string }) {
  const [shown, setShown] = useState(text);
  useEffect(() => {
    const t = setTimeout(() => setShown(text), 420);
    return () => clearTimeout(t);
  }, [text]);
  const pet = petFor(shown);
  return (
    <div aria-hidden="true" className="flex min-h-[300px] flex-col items-center justify-center min-[980px]:min-h-[460px]">
      {/* The hero's speech bubble: white in both themes, tail pointing at the pet. */}
      <p className="relative mb-6 max-w-[calc(100%-20px)] rounded-2xl border border-[rgba(17,18,22,.1)] bg-white px-3.5 py-2.5 text-[14px] leading-[1.35] tracking-[-0.01em] text-[#111216] after:absolute after:-bottom-[6px] after:left-1/2 after:size-[11px] after:-translate-x-1/2 after:rotate-45 after:rounded-br-[3px] after:border-b after:border-r after:border-[rgba(17,18,22,.1)] after:bg-white after:content-['']">
        {speechFor(shown)}
      </p>
      <div className="relative">
        {/* Soft contact shadow, the stage's floor. */}
        <span className="absolute -bottom-3 left-1/2 h-7 w-[90%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgba(17,18,22,.16),transparent)] dark:bg-[radial-gradient(closest-side,rgba(0,0,0,.5),transparent)]" />
        <DnaBot seed={pet.seed} hint={pet.hint} size={220} className="relative" idle />
      </div>
    </div>
  );
}

function PersonaLoading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), SLOW_PERSONA_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <div role="status" className={CARD}>
      {/* Static placeholders: a pulse here would read as a spinner. */}
      <div aria-hidden="true" className="flex items-center gap-4">
        <span className="size-14 rounded-r2 bg-surface-2" />
        <span className="h-6 w-2/3 rounded-r1 bg-surface-2" />
      </div>
      <p className="text-sm text-muted">{slow ? "Still working. This is taking longer than usual…" : "Giving your bot a personality…"}</p>
    </div>
  );
}

export function HasBot({ botId, challenge }: { botId: bigint; challenge: string | null }) {
  return (
    <div role="status" className="flex max-w-2xl flex-col gap-4">
      <h1 className={PAGE_TITLE}>You already have bot #{botId.toString()}</h1>
      <p className="text-muted">It&apos;s one bot per person. Coach the one you have.</p>
      <Link href={challenge ? `/challenge/${challenge}` : "/me"} className={PRIMARY_LINK}>
        {challenge ? "Back to the challenge" : "Open my bot"}
      </Link>
    </div>
  );
}

export function CreateFlow() {
  const router = useRouter();
  const [config] = useState(getCreateConfig);
  const [wallet] = useState(getWallet);
  const [qieWallet] = useState(getQieWallet);
  const ok = useMotionOK();
  // undefined on the server and while hydrating, null when there's no usable sentence.
  const stored = useSyncExternalStore<string | undefined>(subscribeDraft, readDraft, noDraftOnServer);
  const check = stored === undefined ? undefined : checkSentence(stored); // storage is editable, so check again
  const sentence = check === undefined ? undefined : check.ok ? check.value : null;
  const [session, setSession] = useState<WalletSession>();
  const [draft, setDraft] = useState<PersonaDraft>();
  const [limits, setLimits] = useState<BotLimits>();
  const [phase, setPhase] = useState<Phase>({ name: "signin", busy: null });
  const [typed, setTyped] = useState(""); // the composer's live text, for the pet preview
  // A step change moves focus to its heading, so keyboard and screen-reader users land on the new step. No scroll jump.
  const titleRef = useRef<HTMLHeadingElement>(null);
  const seenPhase = useRef(phase.name);
  useEffect(() => {
    if (seenPhase.current === phase.name) return;
    seenPhase.current = phase.name;
    titleRef.current?.focus({ preventScroll: true });
  }, [phase.name]);
  const [error, setError] = useState<string | null>(null);
  const personaCall = useRef<AbortController | null>(null);

  useEffect(() => () => personaCall.current?.abort(), []);

  async function loadPersona(signedIn: WalletSession, text: string) {
    if (!config) return;
    setError(null);
    setPhase({ name: "persona", busy: true });
    const call = new AbortController();
    personaCall.current = call;
    try {
      const result = await requestPersona(config.workerUrl, signedIn, text, call.signal, sentenceSeed(text));
      setDraft(result);
      setLimits(result.persona.limits);
      setPhase({ name: "review" });
    } catch (e) {
      if (call.signal.aborted) return; // left the page
      setError(userMessage(e));
      setPhase(needsSignIn(e) ? { name: "signin", busy: null } : { name: "persona", busy: false });
    }
  }

  async function signIn(kind: SignInKind) {
    if (!sentence) return;
    setError(null);
    setPhase({ name: "signin", busy: kind });
    try {
      // Called synchronously from the tap (no await before it), which WebAuthn needs.
      const signedIn = await (kind === "passkey" ? wallet : qieWallet).signIn();
      setSession(signedIn);
      // Signing in again after an expired session keeps the card and the sliders.
      if (draft) return setPhase({ name: "review" });
      // One bot per wallet: say so now, before spending a persona call on a bot they can't launch (#93).
      if (config) {
        const { createChainClient, REGISTRY_ABI } = await import("@/lib/create-bot");
        const read = createChainClient().readContract({ address: config.registry, abi: REGISTRY_ABI, functionName: "botOf", args: [signedIn.address] });
        const botId = await read.catch(() => 0n); // QIE unreachable: carry on, launchBot checks again
        if (botId !== 0n) {
          const challenge = takePendingChallenge();
          setPhase({ name: "has_bot", botId, challenge });
          if (challenge) router.replace(`/challenge/${challenge}`);
          return;
        }
      }
      await loadPersona(signedIn, sentence);
    } catch (e) {
      setError(userMessage(e));
      setPhase({ name: "signin", busy: null });
    }
  }

  async function confirm(txHash: Hex) {
    if (!config || !session || !draft) return;
    setError(null);
    setPhase({ name: "confirming", busy: true, txHash });
    try {
      const { confirmBot, createChainClient } = await import("@/lib/create-bot");
      const botId = await confirmBot({
        config,
        client: createChainClient(),
        owner: session.address,
        personaHash: draft.personaHash,
        txHash,
      });
      const challenge = takePendingChallenge();
      setPhase({ name: "done", botId, txHash, challenge });
      if (challenge) router.replace(`/challenge/${challenge}`);
    } catch (e) {
      setError(userMessage(e));
      // Only a definite on-chain "no" may go back to Launch. Otherwise keep the hash and re-check that tx.
      const failed = e instanceof FlowError && (e.code === "REVERTED" || e.code === "NO_EVENT");
      setPhase(failed ? { name: "review" } : { name: "confirming", busy: false, txHash });
    }
  }

  async function launch() {
    if (!config || !session || !draft || !limits) return;
    setError(null);
    setPhase({ name: "launching", step: "checking" });
    try {
      const { createChainClient, launchBot } = await import("@/lib/create-bot");
      const txHash = await launchBot({
        config,
        client: createChainClient(),
        session,
        personaHash: draft.personaHash,
        limits,
        onStep: (step) => setPhase({ name: "launching", step }),
      });
      await confirm(txHash);
    } catch (e) {
      // Cancelled, rate-limited, refused by the relayer or QIE unreachable: the worker's words, then Launch again.
      setError(userMessage(e));
      setPhase(needsSignIn(e) ? { name: "signin", busy: null } : { name: "review" });
    }
  }

  if (sentence === undefined) {
    // Same shell as the composer, so the footer does not jump when the draft check finishes.
    return (
      <div className="grid gap-8 min-[980px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] min-[980px]:items-start min-[980px]:gap-x-12">
        <div className="flex min-w-0 max-w-2xl flex-col gap-6">
          <h1 className={PAGE_TITLE}>Describe your bot</h1>
          <StepRail current={-1} />
          {/* An invisible copy of the composer reserves its exact height, so the footer does not jump when the draft check finishes. */}
          <div aria-hidden="true" inert className="invisible">
            <SentenceForm />
          </div>
          <p role="status" className="sr-only">
            Loading…
          </p>
        </div>
        <LivePet text="" />
      </div>
    );
  }

  if (sentence === null) {
    return (
      <div className="grid gap-8 min-[980px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] min-[980px]:items-start min-[980px]:gap-x-12">
        {/* min-w-0: the grid item may shrink below its content, so nothing in the composer can widen the page. */}
        <div className="flex min-w-0 max-w-2xl flex-col gap-6">
          <h1 className={PAGE_TITLE}>Describe your bot</h1>
          <StepRail current={-1} />
          {/* The same pill composer as the hero, straight on paper (its colours are theme tokens); the pet beside it morphs as they type. */}
          <SentenceForm onTextChange={(t) => setTyped(t)} />
        </div>
        <LivePet text={typed} />
      </div>
    );
  }

  if (phase.name === "has_bot") return <HasBot botId={phase.botId} challenge={phase.challenge} />;

  if (phase.name === "done") {
    return (
      <div role="status" className="grid gap-6 min-[980px]:grid-cols-2 min-[980px]:items-start min-[980px]:gap-x-12">
        <div className="flex flex-col gap-4">
          <h1 className={PAGE_TITLE}>Your bot is on QIE</h1>
          <p className="text-sm">Bot #{phase.botId.toString()} was created on QIE mainnet.</p>
          <p>
            <ExplorerLink tx={phase.txHash} label="View on explorer" />
          </p>
          {phase.challenge ? (
            <Link href={`/challenge/${phase.challenge}`} className={PRIMARY_LINK}>
              Back to the challenge
            </Link>
          ) : (
            <DebutWait botId={phase.botId.toString()} />
          )}
        </div>
        {draft && (
          <div className="min-[980px]:sticky min-[980px]:top-24">
            <PersonaCard persona={draft.persona} dnaSeed={draft.dnaSeed ?? sentenceSeed(sentence)} />
          </div>
        )}
      </div>
    );
  }

  let blocked: string | null = null;
  if (!config) blocked = "BotFolio's contracts and relayer aren't connected to this site yet.";
  else if (!wallet.available && !qieWallet.available) blocked = "Passkey sign-in isn't switched on yet.";

  const canEdit = phase.name === "signin" || phase.name === "persona" || phase.name === "review";
  const launching = phase.name === "launching";
  const confirming = phase.name === "confirming";
  const stepIndex = phase.name === "signin" ? 0 : phase.name === "persona" || phase.name === "review" ? 1 : 2;

  // Mobile reads top to bottom: sentence, sign-in, the bot, its limits, then the action. Desktop puts the bot beside the steps.
  return (
    <div className="grid gap-6 min-[980px]:grid-cols-2 min-[980px]:items-start min-[980px]:gap-x-12">
      {/* Announces launch progress. It can't sit inside the button: a status role there erases the button's name. */}
      <p role="status" className="sr-only">
        {launching ? STEP_TEXT[phase.step] : confirming && phase.busy ? "Waiting for QIE to confirm" : ""}
      </p>

      <div className="flex flex-col gap-4 min-[980px]:col-start-1 min-[980px]:row-start-1">
        <h1 ref={titleRef} tabIndex={-1} className={`${PAGE_TITLE} focus:outline-none`}>{draft ? "Meet your bot" : "Make your bot"}</h1>
        <StepRail current={stepIndex} />

        <div className="flex items-start justify-between gap-3 rounded-r2 border border-line bg-surface-2 px-4 text-sm">
          <p className="min-w-0 py-3 [overflow-wrap:anywhere]">
            <span className="sr-only">Your sentence: </span>
            <bdi>{sentence}</bdi>
          </p>
          {canEdit && (
            <Link href="/" className={`${TEXT_ACTION} min-w-11 shrink-0 justify-center`}>
              Edit
            </Link>
          )}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {phase.name === "signin" && (
            <motion.div key="signin" {...fadeProps(ok)}>
              <SignInStep
                blocked={blocked}
                busy={phase.busy}
                options={{ passkey: wallet.available, qie: qieWallet.available }}
                onSignIn={signIn}
              />
            </motion.div>
          )}
          {phase.name === "persona" && phase.busy && (
            <motion.div key="persona-loading" {...fadeProps(ok)}>
              <PersonaLoading />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="min-[980px]:col-start-2 min-[980px]:row-span-2 min-[980px]:row-start-1 min-[980px]:sticky min-[980px]:top-24">
        {draft ? (
          <motion.div {...fadeProps(ok)}>
            <PersonaCard persona={draft.persona} dnaSeed={draft.dnaSeed ?? sentenceSeed(sentence)} />
          </motion.div>
        ) : (
          <LivePet text={sentence} />
        )}
      </div>

      <div className="flex flex-col gap-4 min-[980px]:col-start-1 min-[980px]:row-start-2">
        {draft && limits && (
          <>
            <LimitSliders limits={limits} disabled={phase.name !== "review"} onChange={setLimits} />
            {/* SPEC §4.2: the UI states that createBot authorises the runner to trade. */}
            <p className="text-sm text-muted">
              <b className="font-medium text-ink">Your bot trades automatically.</b> By tapping Launch you allow BotFolio&apos;s runner to trade its play
              money within these limits.
            </p>
          </>
        )}

        {error && <ErrorNote>{error}</ErrorNote>}

        {phase.name === "persona" && !phase.busy && session && (
          <PrimaryButton onClick={() => loadPersona(session, sentence)}>Try again</PrimaryButton>
        )}
        {(phase.name === "review" || launching) && (
          <PrimaryButton disabled={launching} onClick={launch}>
            {launching ? STEP_TEXT[phase.step] : "Launch"}
          </PrimaryButton>
        )}
        {confirming && (
          <div className="flex flex-col gap-3">
            {phase.busy ? (
              <p className="text-sm">Waiting for QIE to confirm…</p>
            ) : (
              <PrimaryButton onClick={() => confirm(phase.txHash)}>Check again</PrimaryButton>
            )}
            <p>
              <ExplorerLink tx={phase.txHash} label="View transaction" />
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
