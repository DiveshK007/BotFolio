// Which oracle strand the composer sentence is about. Kept free of three.js so the page and its tests can import it.
export type RibbonFocus = "BTC" | "ETH" | "SOL" | "XRP" | "GOLD";

const RULES: [RegExp, RibbonFocus][] = [
  [/\b(btc|bitcoin)\b/i, "BTC"],
  [/\b(eth|ethereum)\b/i, "ETH"],
  [/\b(sol|solana)\b/i, "SOL"],
  [/\bxrp\b/i, "XRP"],
  [/\bgold\b/i, "GOLD"],
];

/** The asset named first in the sentence, or null. Only the five oracle feeds count. */
export function assetFocus(text: string): RibbonFocus | null {
  let best: RibbonFocus | null = null;
  let at = Infinity;
  for (const [re, f] of RULES) {
    const m = re.exec(text);
    if (m && m.index < at) {
      at = m.index;
      best = f;
    }
  }
  return best;
}
