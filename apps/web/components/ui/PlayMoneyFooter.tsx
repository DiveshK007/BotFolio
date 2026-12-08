import Link from "next/link";
import { SiteControls } from "@/components/site/fx";
import { WordmarkBanner } from "@/components/site/Wordmark";

/**
 * Required on every page (CLAUDE.md, SPEC §11). Rendered once from the root layout.
 * Do not remove or reword the first line.
 */
export const PLAY_MONEY_LINE = "Play money. Not investment advice. No prizes.";

const EXPLORE = [
  ["/leaderboards", "Leaderboards"],
  ["/dex", "Bot Dex"],
  ["/proof", "Proof"],
  ["/safety", "AI safety"],
  ["/judges", "For judges"],
  ["/developers", "Developers"],
] as const;

const COMPANY = [
  ["/about", "About"],
  ["/terms", "Terms of use"],
  ["/privacy", "Privacy"],
] as const;

/** An https feedback form or group (#182 stopgap, master plan B7), or null: the link stays hidden until it's set. */
export function feedbackUrl(raw: string | undefined): string | null {
  return raw && /^https:\/\/\S+$/.test(raw.trim()) ? raw.trim() : null;
}

const FEEDBACK = feedbackUrl(process.env.NEXT_PUBLIC_FEEDBACK_URL);

const linkCls = "inline-flex min-h-11 items-center text-[15px] text-ink underline-offset-4 hover:underline";

/** A link column: a mono label over plain links. No box, no side rule (DESIGN.md v5: whitespace, not borders). */
function Column({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="font-mono text-xs text-muted">{label}</p>
      <ul className="mt-2 flex flex-col">{children}</ul>
    </div>
  );
}

export function PlayMoneyFooter({ feedback = FEEDBACK }: { feedback?: string | null }) {
  return (
    <footer className="overflow-hidden border-t border-line bg-paper text-ink">
      <div className="mx-auto w-full max-w-(--page-max) px-(--pad) pt-16 md:pt-20">
        {/* Legal line first, then the link columns on the same row from 768 px. */}
        <div className="grid grid-cols-1 gap-x-6 gap-y-10 md:grid-cols-2">
          <div>
            <p className="max-w-[18ch] text-[28px] font-medium leading-[1.05] tracking-[-0.03em] md:text-[36px]">{PLAY_MONEY_LINE}</p>
            <p className="mt-4 font-mono text-xs text-muted">Settled against QIE&apos;s official mainnet oracle.</p>
          </div>
          <nav aria-label="Site and legal" className="grid grid-cols-2 gap-6">
            <Column label="Explore">
              {EXPLORE.map(([href, label]) => <li key={href}><Link href={href} className={linkCls}>{label}</Link></li>)}
            </Column>
            <Column label="Company">
              {COMPANY.map(([href, label]) => <li key={href}><Link href={href} className={linkCls}>{label}</Link></li>)}
              {feedback && (
                <li>
                  <a href={feedback} target="_blank" rel="noopener noreferrer" className={linkCls}>Feedback</a>
                </li>
              )}
            </Column>
          </nav>
        </div>
        <div className="mt-12 border-t border-line pt-2">
          <SiteControls />
        </div>
      </div>
      <WordmarkBanner className="mt-10" />
    </footer>
  );
}
