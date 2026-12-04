import { buildReport, previousSnapshot, type BotCounts, type IssueComment, type Stats } from "./report";

export const ISSUE = 180;
const WORKER = process.env.WORKER_URL || "https://botfolio-worker.onrender.com";
const REPO = process.env.GITHUB_REPOSITORY || "DiveshK007/BotFolio";
const API = `https://api.github.com/repos/${REPO}/issues/${ISSUE}/comments`;

/** The worker is on a free Render plan: the first call can take up to a minute to wake it. One retry. */
async function getJson(url: string, headers: Record<string, string> = {}): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(90_000) });
      if (!res.ok) throw new Error(`${url} answered ${res.status}`);
      return await res.json();
    } catch (e) {
      if (attempt >= 2) throw e;
      await new Promise((r) => setTimeout(r, 5_000));
    }
  }
}

function githubHeaders(): Record<string, string> {
  const token = process.env.GITHUB_TOKEN;
  return { accept: "application/vnd.github+json", ...(token ? { authorization: `Bearer ${token}` } : {}) };
}

/** Every comment on the issue, oldest first. */
async function issueComments(): Promise<IssueComment[]> {
  const all: IssueComment[] = [];
  for (let page = 1; ; page++) {
    const batch = (await getJson(`${API}?per_page=100&page=${page}`, githubHeaders())) as IssueComment[];
    all.push(...batch);
    if (batch.length < 100) return all;
  }
}

async function botCounts(): Promise<BotCounts> {
  try {
    const body = (await getJson(`${WORKER}/bots`)) as { bots?: { isHouse: boolean }[] };
    // shortcut: /bots returns at most 500 (BOTS_LIMIT), so past 500 bots this undercounts; add a count to /stats then.
    const bots = body.bots ?? [];
    return { user: bots.filter((b) => !b.isHouse).length, house: bots.filter((b) => b.isHouse).length };
  } catch {
    return null;
  }
}

/** `--dry-run` prints the report; otherwise it posts it as a new comment on #180 (needs GITHUB_TOKEN). */
export async function main(argv: string[]): Promise<number> {
  const dryRun = argv.includes("--dry-run");
  const body = (await getJson(`${WORKER}/stats`)) as { ok?: boolean; stats?: Stats };
  if (!body.ok || !body.stats?.userSigned || !body.stats.system) throw new Error(`/stats didn't return stats: ${JSON.stringify(body).slice(0, 200)}`);
  const [bots, comments] = await Promise.all([botCounts(), issueComments()]);
  const report = buildReport(body.stats, bots, previousSnapshot(comments));

  if (dryRun) {
    console.log(report);
    return 0;
  }
  if (!process.env.GITHUB_TOKEN) throw new Error("GITHUB_TOKEN is not set (use --dry-run to print instead)");
  const res = await fetch(API, {
    method: "POST",
    headers: { ...githubHeaders(), "content-type": "application/json" },
    body: JSON.stringify({ body: report }),
  });
  if (!res.ok) throw new Error(`posting to #${ISSUE} failed: ${res.status} ${await res.text()}`);
  console.log(`Posted ${((await res.json()) as { html_url: string }).html_url}`);
  return 0;
}
