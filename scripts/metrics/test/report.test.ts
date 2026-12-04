import { describe, expect, it } from "vitest";
import { buildReport, previousSnapshot, REPORT_AUTHOR, TARGETS, type Snapshot, type Stats } from "../src/report";

function stats(over: { wallets?: number; recurring?: number; active30d?: number; corrections?: number; systemTxs?: number; asOf?: string } = {}): Stats {
  const wallets = over.wallets ?? 6;
  const corrections = over.corrections ?? 0;
  return {
    asOf: over.asOf ?? "2026-12-07T04:30:00.000Z",
    userSigned: {
      txs: wallets + corrections,
      signers: wallets,
      active7d: 5,
      active30d: over.active30d ?? 6,
      recurring: over.recurring ?? 0,
      byAction: {
        createBot: { txs: wallets, wallets },
        correction: { txs: corrections, wallets: corrections ? 1 : 0 },
        challengeAccept: { txs: 0, wallets: 0 },
      },
    },
    system: { txs: over.systemTxs ?? 25, byKind: { runnerTrades: 16, seasonCloses: 3, scoreCommits: 3, houseBots: 3 } },
  };
}

const block = (s: Snapshot) => `old report\n<!-- metrics:${JSON.stringify(s)} -->`;
const row = (report: string, label: string) => report.split("\n").find((l) => l.startsWith(`| ${label} |`));

describe("buildReport", () => {
  it("shows each milestone against its target with progress", () => {
    const r = buildReport(stats({ wallets: 45, recurring: 6, active30d: 150 }), { user: 45, house: 3 }, null);
    expect(row(r, "Wallet growth")).toBe(`| Wallet growth | wallets that signed createBot | 45 | ${TARGETS.wallets} | 15% | n/a |`);
    expect(row(r, "Recurring users")).toContain(`| 6 | ${TARGETS.recurring} | 10% |`);
    expect(row(r, "Monthly active usage")).toContain(`| 150 | ${TARGETS.active30d} | 100% |`);
    expect(r).toContain("Targets are our own proposal");
  });

  it("computes week over week from the previous block", () => {
    const prev = previousSnapshot([{ user: { login: REPORT_AUTHOR }, body: block({ v: 1, stats: stats({ wallets: 6, recurring: 2, active30d: 9, corrections: 4, systemTxs: 20 }), bots: { user: 6, house: 3 } }) }]);
    const r = buildReport(stats({ wallets: 10, recurring: 2, active30d: 7, corrections: 9, systemTxs: 40 }), { user: 10, house: 3 }, prev);
    expect(row(r, "Wallet growth")).toMatch(/\| \+4 \|$/);
    expect(row(r, "Recurring users")).toMatch(/\| 0 \|$/);
    expect(row(r, "Monthly active usage")).toMatch(/\| -2 \|$/);
    expect(row(r, "Coach a call (correction)")).toBe("| Coach a call (correction) | 9 | 1 | +5 |");
    expect(r).toContain("Public bots: **10** made by people (+4)");
    // 04:30 UTC is 10:00 IST; the exact punctuation is ICU's.
    expect(r).toMatch(/vs Mon,? 7 Dec 2026,? 10:00 IST/);
  });

  it("says n/a when there is no previous block", () => {
    expect(previousSnapshot([])).toBeNull();
    expect(previousSnapshot([{ user: { login: REPORT_AUTHOR }, body: "no block here" }, { user: { login: REPORT_AUTHOR }, body: "<!-- metrics:{broken -->" }])).toBeNull();
    const r = buildReport(stats(), null, null);
    expect(r).toContain("n/a, this is the first report");
    expect(row(r, "Wallet growth")).toMatch(/\| n\/a \|$/);
    expect(r).toContain("Public bots: unavailable this week");
  });

  it("ignores blocks pasted by anyone but the workflow, and takes the newest", () => {
    const old = block({ v: 1, stats: stats({ wallets: 1 }), bots: null });
    const newer = block({ v: 1, stats: stats({ wallets: 3 }), bots: null });
    const fake = block({ v: 1, stats: stats({ wallets: 999 }), bots: null });
    const prev = previousSnapshot([
      { user: { login: REPORT_AUTHOR }, body: old },
      { user: { login: REPORT_AUTHOR }, body: newer },
      { user: { login: "someone" }, body: fake },
    ]);
    expect(prev?.stats.userSigned.signers).toBe(3);
  });

  it("keeps system txs in their own section, out of the user numbers", () => {
    const r = buildReport(stats({ wallets: 6, systemTxs: 25 }), null, null);
    const [user, system] = r.split("### System txs (not user activity)");
    expect(user).toContain("User-signed txs: **6**");
    expect(user).not.toMatch(/Runner trades|25/);
    expect(system).toContain("Total: **25**");
    expect(system).toContain("- Runner trades (bots on autopilot): 16");
  });

  it("round-trips its own block and stays within the copy rules", () => {
    const r = buildReport(stats({ wallets: 8 }), { user: 8, house: 3 }, null);
    expect(previousSnapshot([{ user: { login: REPORT_AUTHOR }, body: r }])?.stats.userSigned.signers).toBe(8);
    expect(r).toContain("Play money. Not investment advice. No prizes.");
    expect(r.replace("Not investment advice", "")).not.toMatch(/\b(invest\w*|earn\w*|profit\w*|trustless|decentrali[sz]ed)\b/i);
  });
});
