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

const linkCls = "inline-flex min-h-11 items-center text-sm text-ink hover:text-accent-ink";

function Column({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-line py-4 sm:px-6 sm:odd:border-r sm:odd:pl-0 sm:even:pr-0">
      <p className="font-mono text-xs text-muted">{label}</p>
      <ul className="mt-1 flex flex-col">{children}</ul>
    </div>
  );
}

export function PlayMoneyFooter({ feedback = FEEDBACK }: { feedback?: string | null }) {
  return (
    <footer className="overflow-hidden border-t border-line bg-paper text-ink">
      <div className="mx-auto w-full max-w-[1280px] px-4 pt-12 md:px-8">
        <p className="text-lg font-medium tracking-[-0.01em]">{PLAY_MONEY_LINE}</p>
        <p className="mt-1 text-sm text-muted">Settled against QIE&apos;s official mainnet oracle.</p>
        <nav aria-label="Site and legal" className="mt-8 grid grid-cols-1 border-t border-line sm:grid-cols-2">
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
        <SiteControls />
      </div>
      <WordmarkBanner className="mt-12 h-[16vw]" />
    </footer>
  );
}
