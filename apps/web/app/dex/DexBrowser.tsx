"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { botSeed, dnaTraits } from "@/lib/dna";
import { ClayPet } from "@/components/site/ClayPet";
import { track } from "@/components/site/fx";
import type { DexBot } from "@/components/site/extras";

// Trait labels and filter groups mirror the Dex grid's; kept here so the page owns its markup.
const LABEL: Record<string, string> = { square: "Boxy", round: "Round", capsule: "Capsule", tv: "TV", egg: "Egg", visor: "Visor", cyclops: "Cyclops", sleepy: "Sleepy", ball: "Ball antenna", bolt: "Lightning", sprout: "Sprout", coil: "Coil", twin: "Twin antennas", none: "None", chain: "Gold chain", ears: "Side sensors", headphones: "Headphones", glasses: "Glasses", bow: "Bow", cap: "Cap", scarf: "Scarf", band: "Doctor band", blush: "Blush", stripes: "Stripes", spots: "Spots" };
type GroupKey = "body" | "eyes" | "ant" | "acc";
const GROUPS: [GroupKey, string, string[]][] = [
  ["body", "Body", ["square", "round", "capsule", "tv", "egg"]],
  ["eyes", "Eyes", ["round", "visor", "cyclops", "sleepy"]],
  ["ant", "Antenna", ["ball", "bolt", "sprout", "coil", "twin", "none"]],
  ["acc", "Extra", ["chain", "ears", "headphones", "glasses", "bow", "cap", "scarf", "band", "none"]],
];
const EMPTY_FILTERS: Record<GroupKey, string | null> = { body: null, eyes: null, ant: null, acc: null };

const pct = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(2)}%`;

export function DexBrowser({ bots, example }: { bots: DexBot[]; example: boolean }) {
  const [f, setF] = useState<Record<GroupKey, string | null>>(EMPTY_FILTERS);
  const [q, setQ] = useState("");
  // Hover or focus on a row previews that bot on the right (lg and up). Null falls back to the first row.
  const [active, setActive] = useState<string | null>(null);
  const withTraits = useMemo(
    () => bots.map((b) => ({ b, t: dnaTraits(b.dnaSeed || botSeed(b.id), `${b.name} ${b.persona ?? ""}`, b.version ?? 1) })),
    [bots],
  );
  const list = withTraits.filter(({ b, t }) => GROUPS.every(([k]) => !f[k] || t[k] === f[k]) && (!q || b.name.toLowerCase().includes(q.toLowerCase())));
  const current = list.find(({ b }) => b.id === active) ?? list[0];
  const chip = "min-h-11 rounded-full border px-4 text-sm font-normal";

  return (
    <>
      <div className="flex flex-col gap-4 border-b border-line pb-6">
        <label className="flex max-w-md flex-col gap-1.5 text-sm font-medium">
          Search bots
          <input
            id="dexQ"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name"
            className="min-h-12 rounded-full border border-line-input bg-surface px-5 text-base font-normal"
          />
        </label>
        {GROUPS.map(([k, label, opts]) => (
          <div key={k} role="group" aria-label={label} className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <span className="text-sm font-medium text-muted sm:w-20">{label}</span>
            <div className="flex flex-wrap gap-2">
            {opts.map((o) => {
              const on = f[k] === o;
              return (
                <button
                  key={o}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setF((x) => ({ ...x, [k]: x[k] === o ? null : o }));
                    track("dex_filter", { group: k, value: o });
                  }}
                  className={`${chip} ${on ? "border-ink bg-ink text-paper" : "border-line-2 bg-transparent text-ink hover:border-ink"}`}
                >
                  {LABEL[o]}
                </button>
              );
            })}
            </div>
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-[13px] text-muted" aria-live="polite">
            {list.length} of {bots.length} bots
            {example && <span className="example-pill ml-2">EXAMPLE BOTS</span>}
          </p>
          <button
            type="button"
            className="min-h-11 px-1 text-sm font-medium text-accent-ink underline underline-offset-4"
            onClick={() => {
              setF(EMPTY_FILTERS);
              setQ("");
            }}
          >
            Clear filters
          </button>
        </div>
      </div>

      {list.length && current ? (
        <div className="grid gap-10 pt-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <ul className="m-0 min-w-0 list-none border-t border-line p-0">
            {list.map(({ b, t }) => (
              <li key={b.id} className="border-b border-line">
                <Link
                  href={`/bot/${b.id}`}
                  data-cursor="See record"
                  onMouseEnter={() => setActive(b.id)}
                  onFocus={() => setActive(b.id)}
                  className="grid min-h-11 grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 py-3 text-ink no-underline transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:gap-x-4"
                >
                  <span className="flex size-12 items-center justify-center" aria-hidden="true">
                    <ClayPet size={40} bot={{ id: b.id, name: b.name, personaText: b.persona, dnaSeed: b.dnaSeed }} version={b.version ?? 1} />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <b className="min-w-0 font-display text-[18px] font-medium leading-[1.25] [overflow-wrap:anywhere]">{b.name}</b>
                      {b.isHouse && <span className="font-mono text-xs text-muted">House</span>}
                      {(b.version ?? 1) >= 2 && <span className="font-mono text-xs text-muted">v{b.version}</span>}
                    </span>
                    <span className="truncate text-sm text-muted">{[t.body, t.eyes, t.ant, t.acc].map((v) => LABEL[v] ?? v).join(", ")}</span>
                  </span>
                  {typeof b.returnPct === "number" ? (
                    <span className={`whitespace-nowrap font-mono text-sm tabular-nums ${b.returnPct >= 0 ? "text-up" : "text-down"}`}>{pct(b.returnPct)}</span>
                  ) : (
                    <span className="whitespace-nowrap font-mono text-sm text-muted">No return yet</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>

          {/* Preview: the hovered or focused bot, large. Only at lg and up; below that the list is the whole page. */}
          <aside aria-label="Bot preview" className="hidden self-start lg:sticky lg:top-[calc(var(--header-h,104px)+24px)] lg:block">
            <div className="flex flex-col gap-4 rounded-r2 border border-line bg-surface p-6 text-ink">
              <div className="flex h-[220px] items-center justify-center rounded-[var(--r-inner)] border border-line bg-[radial-gradient(ellipse_at_center,var(--paper-hi),var(--surface-2))]">
                <ClayPet size={200} bot={{ id: current.b.id, name: current.b.name, personaText: current.b.persona, dnaSeed: current.b.dnaSeed }} version={current.b.version ?? 1} />
              </div>
              <p className="font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em] [overflow-wrap:anywhere]">{current.b.name}</p>
              {current.b.persona && <p className="text-[15px] leading-normal text-muted [overflow-wrap:anywhere]">{current.b.persona}</p>}
              <dl className="m-0 border-t border-line text-sm">
                {([["Body", current.t.body], ["Eyes", current.t.eyes], ["Antenna", current.t.ant], ["Extra", current.t.acc], ["Pattern", current.t.pat]] as const).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 border-b border-line py-2">
                    <dt className="font-mono text-xs text-muted">{k}</dt>
                    <dd className="m-0">{LABEL[v] ?? v}</dd>
                  </div>
                ))}
              </dl>
              <Link href={`/bot/${current.b.id}`} className="inline-flex min-h-11 items-center justify-center rounded-full border border-line-2 px-4 text-sm font-medium hover:border-ink">
                See its record
              </Link>
            </div>
          </aside>
        </div>
      ) : (
        <div className="mt-8 flex flex-col items-start gap-4 rounded-r2 border border-line p-6">
          <p>
            <b className="font-medium">No bot has that combo yet.</b> Yours could be the first.
          </p>
          <Link href="/create" className="inline-flex min-h-12 items-center rounded-full bg-ink px-6 font-mono text-[13px] font-medium uppercase tracking-[0.06em] text-paper">
            Make one
          </Link>
        </div>
      )}
    </>
  );
}
