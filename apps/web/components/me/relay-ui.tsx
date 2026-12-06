"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { Hex } from "viem";
import { CARD, ErrorNote, GHOST, PrimaryButton, TEXT_ACTION } from "@/components/create/controls";
import { EmptyState } from "@/components/ui/EmptyState";
import { ExplorerLink } from "@/components/ui/ExplorerLink";
import type { OwnerConfig } from "@/lib/config";
import { FlowError, userMessage } from "@/lib/errors";
import { confirmAction, createChainClient, relayAction, type ActionEvent, type LaunchStep, type OwnerAction } from "@/lib/relay-call";
import type { SignInKind } from "@/components/create/SignInStep";
import { getQieWallet, getWallet, type Wallet, type WalletSession } from "@/lib/wallet";

export type RelayPhase =
  | { name: "idle" }
  | { name: "busy"; step: LaunchStep | "confirming" }
  | { name: "done"; txHash: Hex; event: ActionEvent }
  | { name: "error"; message: string; code?: string; txHash?: Hex; action?: OwnerAction };

/** Relay refusals from #326 in plain words; everything else keeps the worker's own message. */
const REFUSALS: Record<string, string> = {
  PICK_MISMATCH: "That isn't the pick you made before seeing your bot's call, so nothing was sent. Tap again: your first pick stands.",
  TERMS_NOT_ACCEPTED: "Please confirm you're 18 or older and accept the Terms first. Nothing was sent.",
};
export const refusalMessage = (e: unknown) => (e instanceof FlowError && REFUSALS[e.code]) || userMessage(e);

export const STEP_TEXT: Record<LaunchStep | "confirming", string> = {
  checking: "Checking QIE…",
  signing: "Confirm with your passkey…",
  relaying: "Sending. We pay the gas…",
  confirming: "Waiting for QIE to confirm…",
};

/**
 * One owner action at a time: relay → receipt. "done" only comes from a mined receipt with the action's own event.
 * A lost or slow answer keeps the tx hash, so "Check again" looks at that tx instead of signing a second one.
 */
export function useRelay(config: OwnerConfig | null, session: WalletSession | null) {
  const [client] = useState(createChainClient);
  const [phase, setPhase] = useState<RelayPhase>({ name: "idle" });

  async function confirm(action: OwnerAction, txHash: Hex): Promise<ActionEvent | null> {
    if (!config) return null;
    setPhase({ name: "busy", step: "confirming" });
    try {
      const event = await confirmAction({ config, client, action, txHash });
      setPhase({ name: "done", txHash, event });
      return event;
    } catch (e) {
      const pending = e instanceof FlowError && e.code === "NOT_CONFIRMED";
      setPhase({ name: "error", message: userMessage(e), txHash, ...(pending && { action }) });
      return null;
    }
  }

  async function run(action: OwnerAction): Promise<ActionEvent | null> {
    if (!config || !session) return null;
    setPhase({ name: "busy", step: "checking" });
    let txHash: Hex;
    try {
      txHash = await relayAction({ config, client, session, action, onStep: (step) => setPhase({ name: "busy", step }) });
    } catch (e) {
      setPhase({ name: "error", message: refusalMessage(e), ...(e instanceof FlowError && { code: e.code }) });
      return null;
    }
    return confirm(action, txHash);
  }

  const busy = phase.name === "busy";
  const recheck = phase.name === "error" && phase.action && phase.txHash ? () => confirm(phase.action!, phase.txHash!) : undefined;
  return { phase, busy, run, recheck, reset: () => setPhase({ name: "idle" }), fail: (message: string) => setPhase({ name: "error", message }) };
}

/** Progress, error or the explorer link for the user's own signed tx. */
export function ActionStatus({ phase, done, onRecheck }: { phase: RelayPhase; done: ReactNode; onRecheck?: () => void }) {
  if (phase.name === "idle") return null;
  if (phase.name === "busy") {
    return (
      <p role="status" className="text-sm text-muted">
        {STEP_TEXT[phase.step]}
      </p>
    );
  }
  if (phase.name === "done") {
    return (
      <p role="status" className="flex flex-wrap items-center gap-2 text-sm">
        <span>{done}</span>
        <ExplorerLink tx={phase.txHash} label="View on explorer" />
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <ErrorNote>{phase.message}</ErrorNote>
      {phase.code === "TERMS_NOT_ACCEPTED" && (
        <Link href="/" className={`${TEXT_ACTION} self-start`}>
          Confirm you&apos;re 18+ and accept the Terms
        </Link>
      )}
      {phase.txHash && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
          Your tx: <ExplorerLink tx={phase.txHash} />
          {onRecheck && (
            <button type="button" onClick={onRecheck} className={TEXT_ACTION}>
              Check again
            </button>
          )}
        </p>
      )}
    </div>
  );
}

export type Wallets = Record<SignInKind, Wallet>;

/**
 * Sign-in for the owner screens: passkey (Privy) and/or Connect QIE Wallet, whichever this device has. The session
 * lands in the wallet store, so useSession() picks it up. Each button calls signIn() inside the tap (iOS WebAuthn).
 */
export function SignInCard({
  why,
  wallets: given,
  unavailableAction = { href: "/leaderboards", label: "See the leaderboards" },
  children,
}: {
  why: string;
  wallets?: Wallets;
  unavailableAction?: { href: string; label: string };
  children?: ReactNode;
}) {
  const [wallets] = useState<Wallets>(() => given ?? { passkey: getWallet(), qie: getQieWallet() });
  const [busy, setBusy] = useState<SignInKind | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!wallets.passkey.available && !wallets.qie.available) {
    return (
      <EmptyState mascot role="status" title="Sign-in isn't live yet" action={unavailableAction}>
        <p>Sign-in isn&apos;t switched on on this site yet. Every bot&apos;s public page still works.</p>
      </EmptyState>
    );
  }
  function signIn(kind: SignInKind) {
    setBusy(kind);
    setError(null);
    wallets[kind]
      .signIn()
      .catch((e: unknown) => setError(userMessage(e)))
      .finally(() => setBusy(null));
  }
  return (
    <section className={CARD}>
      <p className="text-sm">{why}</p>
      {wallets.passkey.available && (
        <PrimaryButton disabled={busy !== null} onClick={() => signIn("passkey")}>
          {busy === "passkey" ? "Waiting for your passkey…" : "Sign in with passkey"}
        </PrimaryButton>
      )}
      {wallets.qie.available && (
        <button type="button" disabled={busy !== null} onClick={() => signIn("qie")} className={`${GHOST} h-12 w-full`}>
          {busy === "qie" ? "Check your wallet…" : "Connect QIE Wallet"}
        </button>
      )}
      <p className="text-center text-xs text-muted">No seed phrase, no gas. You never pay.</p>
      {error && <ErrorNote>{error}</ErrorNote>}
      {children}
    </section>
  );
}

/** While the wallet store is still restoring a session: don't flash "sign in" at someone who is signed in. */
export function SessionLoading() {
  return (
    <p role="status" className="text-sm text-muted">
      Checking your sign-in…
    </p>
  );
}

/** Shown in place of an action whose contract or worker isn't connected yet. */
export function NotLive({ children }: { children: ReactNode }) {
  return <p className="rounded-r2 bg-surface-2 p-4 text-sm text-muted">{children}</p>;
}
