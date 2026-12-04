"use client";

import { useEffect, useState } from "react";
import { ErrorNote } from "@/components/create/controls";
import { userMessage } from "@/lib/errors";
import { readPushState, turnOffPush, turnOnPush, type PushState } from "@/lib/push";
import type { OwnerCtx } from "./OwnerActions";

const ghost = "inline-flex min-h-11 items-center justify-center rounded-full border border-line px-4 text-sm font-semibold disabled:opacity-60";
// Public by design: the browser needs it to subscribe. Literal read, so Next inlines it.
const VAPID_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

export const ALERTS_LINE: Record<PushState, string> = {
  on: "Alerts are on for this device.",
  off: "Get an alert when your bot wants a big move, when Daily Call opens and when its next version is ready.",
  blocked: "Alerts are blocked for this site. Allow notifications in your browser settings, then reload.",
  ios_install: "On iPhone, add BotFolio to your Home Screen (Share → Add to Home Screen) and open it from there to turn on alerts.",
  unsupported: "This browser can't show alerts.",
};

/** #94 "Turn on alerts". Permission is asked only on the tap. Hidden until the site has a VAPID key. */
export function AlertsToggle({ ctx }: { ctx: OwnerCtx }) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (VAPID_KEY) readPushState().then(setState, () => setState("unsupported"));
  }, []);
  if (!VAPID_KEY || !state) return null;

  async function change(run: () => Promise<PushState>) {
    setBusy(true);
    setError(null);
    try {
      setState(await run());
    } catch (e) {
      setError(userMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const { workerUrl } = ctx.config;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted">{ALERTS_LINE[state]}</p>
      {state === "off" && (
        <button type="button" className={ghost} disabled={busy} onClick={() => change(() => turnOnPush(workerUrl, ctx.session, VAPID_KEY))}>
          Turn on alerts
        </button>
      )}
      {state === "on" && (
        <button type="button" className={ghost} disabled={busy} onClick={() => change(() => turnOffPush(workerUrl, ctx.session))}>
          Turn off alerts
        </button>
      )}
      {error && <ErrorNote>{error}</ErrorNote>}
    </div>
  );
}
