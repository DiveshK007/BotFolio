/**
 * Weekly traction report (#180, SPEC §12.4) built from the worker's GET /stats.
 * Pure functions only: fetching and posting live in main.ts.
 *
 * Users are counted by the wallet that signed (_msgSender), as /stats already does. System txs (relayer, runner,
 * admin keys) are listed in their own section and never added to a user number.
 */

/** Shape of `stats` in GET /stats (apps/worker/src/stats/stats.ts ActivityStats). Copied, not imported, so this
 * script doesn't pull in the whole worker. */
export interface Stats {
  asOf: string;
  userSigned: {
    txs: number;
    signers: number;
    active7d: number;
    active30d: number;
    recurring: number;
    byAction: Record<string, { txs: number; wallets: number }>;
  };
  system: { txs: number; byKind: Record<string, number> };
}

/** Public bots from GET /bots, split by owner. null = the list didn't answer. */
export type BotCounts = { user: number; house: number } | null;

/** What the hidden block in each report comment holds, for next week's comparison. */
export interface Snapshot {
  v: 1;
  stats: Stats;
  bots: BotCounts;
}

/**
 * Our own proposed targets for the 3 payout milestones. QIE's terms only say "any 3 traction milestones within
 * 90 days"; the thresholds below are not from QIE (UNVERIFIED: no official numbers seen).
 */
export const TARGETS = { wallets: 300, recurring: 60, active30d: 150 } as const;

/** The three milestone rows. `path` is where the number sits in Stats (SPEC §12.4 definitions). */
export const MILESTONES = [
  { label: "Wallet growth", what: "wallets that signed createBot", path: ["userSigned", "byAction", "createBot", "wallets"], target: TARGETS.wallets },
  { label: "Recurring users", what: "wallets with user-signed txs in 2+ seasons", path: ["userSigned", "recurring"], target: TARGETS.recurring },
  { label: "Monthly active usage", what: "wallets with a user-signed tx in the last 30 days", path: ["userSigned", "active30d"], target: TARGETS.active30d },
] as const;

const ACTION_LABELS: Record<string, string> = {
  createBot: "Create a bot",
  approveV2: "Approve a new bot version",
  correction: "Coach a call (correction)",
  bigMove: "Approve a big move",
  dailyCall: "Daily Call",
  challengeCreate: "Start a challenge",
  challengeAccept: "Accept a challenge",
};

const SYSTEM_LABELS: Record<string, string> = {
  runnerTrades: "Runner trades (bots on autopilot)",
  dailyCallSettles: "Daily Call settlements",
  seasonCloses: "Season closes",
  scoreCommits: "Trust score commits",
  houseBots: "House bot txs (admin key)",
};

export const REPORT_AUTHOR = "github-actions[bot]";
const BLOCK = /<!-- metrics:(\{.*\}) -->/;

/** A number at `path`, or undefined if it isn't there. The previous block is old JSON, so nothing is assumed. */
export function numberAt(obj: unknown, path: readonly string[]): number | undefined {
  let v: unknown = obj;
  for (const k of path) v = v && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined;
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

export interface IssueComment {
  body?: string | null;
  user?: { login?: string } | null;
}

/**
 * The newest snapshot posted by this workflow. Only comments by github-actions[bot] count: anyone can comment
 * on a public issue, and a pasted block must not change next week's numbers.
 */
export function previousSnapshot(comments: readonly IssueComment[]): Snapshot | null {
  for (let i = comments.length - 1; i >= 0; i--) {
    const c = comments[i]!;
    if (c.user?.login !== REPORT_AUTHOR) continue;
    const m = BLOCK.exec(c.body ?? "");
    if (!m) continue;
    try {
      const s = JSON.parse(m[1]!) as Snapshot;
      if (s && typeof s === "object" && s.stats && typeof s.stats === "object") return s;
    } catch {
      // A broken block: try the one before it.
    }
  }
  return null;
}

/** "Fri, 4 Dec 2026, 18:38 IST". */
export function ist(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const s = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
  return `${s} IST`;
}

/** "+3", "0", "-2", or "n/a" when last week had no number. */
export function delta(now: number, before: number | undefined): string {
  if (before === undefined) return "n/a";
  const d = now - before;
  return d > 0 ? `+${d}` : String(d);
}

export function progress(now: number, target: number): string {
  return `${Math.floor((now / target) * 100)}%`;
}

export function buildReport(stats: Stats, bots: BotCounts, prev: Snapshot | null): string {
  const was = (path: readonly string[]) => (prev ? numberAt(prev.stats, path) : undefined);
  const wow = prev ? `vs ${ist(prev.stats.asOf)}` : "n/a, this is the first report";
  const lines: string[] = [];

  lines.push(`## BotFolio weekly traction: ${ist(stats.asOf)}`);
  lines.push("");
  lines.push("Source: worker `GET /stats` (counts over contract events our indexer read from QIE mainnet).");
  lines.push("Users are counted by the wallet that signed the request (`_msgSender`). Week over week: " + wow + ".");
  lines.push("");

  lines.push("### Payout milestones");
  lines.push("");
  lines.push("| Milestone | Counts | Now | Target | Progress | Week over week |");
  lines.push("|---|---|---:|---:|---:|---:|");
  for (const m of MILESTONES) {
    const now = numberAt(stats, m.path) ?? 0;
    lines.push(`| ${m.label} | ${m.what} | ${now} | ${m.target} | ${progress(now, m.target)} | ${delta(now, was(m.path))} |`);
  }
  lines.push("");
  lines.push("Targets are our own proposal, not numbers from QIE (UNVERIFIED: QIE's terms only say \"any 3 traction milestones within 90 days\").");
  lines.push("");

  lines.push("### User-signed activity");
  lines.push("");
  const u = stats.userSigned;
  lines.push(`- All signing wallets: **${u.signers}** (${delta(u.signers, was(["userSigned", "signers"]))})`);
  lines.push(`- Active in the last 7 days: **${u.active7d}** (${delta(u.active7d, was(["userSigned", "active7d"]))})`);
  lines.push(`- User-signed txs: **${u.txs}** (${delta(u.txs, was(["userSigned", "txs"]))})`);
  if (bots) {
    const userBotsWas = prev?.bots ? numberAt(prev.bots, ["user"]) : undefined;
    lines.push(`- Public bots: **${bots.user}** made by people (${delta(bots.user, userBotsWas)}), plus ${bots.house} house bots`);
  } else {
    lines.push("- Public bots: unavailable this week (`GET /bots` didn't answer)");
  }
  lines.push("");
  lines.push("| Action | Txs | Wallets | Txs week over week |");
  lines.push("|---|---:|---:|---:|");
  for (const [k, v] of Object.entries(u.byAction)) {
    lines.push(`| ${ACTION_LABELS[k] ?? k} | ${v.txs} | ${v.wallets} | ${delta(v.txs, was(["userSigned", "byAction", k, "txs"]))} |`);
  }
  lines.push("");
  lines.push("Challenges have no time stored, so they count in totals but not in the 7/30-day or season numbers (those undercount, never overcount).");
  lines.push("");

  lines.push("### System txs (not user activity)");
  lines.push("");
  lines.push(`Sent by our relayer, runner and admin keys. Never added to the numbers above. Total: **${stats.system.txs}** (${delta(stats.system.txs, was(["system", "txs"]))})`);
  lines.push("");
  for (const [k, v] of Object.entries(stats.system.byKind)) lines.push(`- ${SYSTEM_LABELS[k] ?? k}: ${v}`);
  lines.push("");

  lines.push("_Play money. Not investment advice. No prizes._");
  lines.push("");
  const snapshot: Snapshot = { v: 1, stats, bots };
  lines.push(`<!-- metrics:${JSON.stringify(snapshot)} -->`);
  return lines.join("\n");
}
