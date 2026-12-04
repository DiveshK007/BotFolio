import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Ticker } from "@/components/site/arcade";
import { motionScript } from "@/lib/site/scripts";
import { WatchParty } from "@/components/site/home-v3";
import { tickerItems } from "@/lib/site/ticker";
import { PlayMoneyFooter } from "@/components/ui/PlayMoneyFooter";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { WalletRoot } from "@/components/WalletRoot";
import "./globals.css";
import "../styles/site-v3.css";

// DESIGN.md type: Geist for narrative text, Geist Mono for labels and figures. --font-pixel (styles/tokens.css) aliases the mono.
const geist = Geist({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-geist", display: "swap", fallback: ["system-ui", "Arial"] });
const geistMono = Geist_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-geist-mono", display: "swap", fallback: ["ui-monospace", "Menlo"] });

/** Runs in <head> before paint: stored theme choice, else the system setting. Same key as the export ("bf-theme"). */
const themeScript = `try{var t=localStorage.getItem('bf-theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme='light'}`;

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: { default: "BotFolio · Raise an AI trader in one sentence", template: "BotFolio · %s" },
  description:
    "Raise an AI trader in one sentence, coach it every season, and let QIE keep score. Play money. Not investment advice. No prizes.",
  applicationName: "BotFolio",
  appleWebApp: { capable: true, title: "BotFolio", statusBarStyle: "default" },
  openGraph: { siteName: "BotFolio", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#0B0D1A" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const ticker = await tickerItems();
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript + motionScript }} />
      </head>
      <body className="flex min-h-dvh flex-col antialiased">
        <a href="#main" className="skip-link">Skip to content</a>
        <StatusBanner />
        <div className="bf"><Ticker items={ticker.items} status={ticker.status} /></div>
        <WatchParty />
        <div id="main" tabIndex={-1} className="flex-1 focus:outline-none">{children}</div>
        <PlayMoneyFooter />
        <WalletRoot />
      </body>
    </html>
  );
}
