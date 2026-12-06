import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Ticker } from "@/components/site/arcade";
import { motionScript } from "@/lib/site/scripts";
import { Preloader } from "@/components/site/Preloader";
import { RouteProgress } from "@/components/site/RouteProgress";
import { preloadCriticalCss, preloadGateScript } from "@/components/site/preloader-logic";
import { WatchParty } from "@/components/site/home-v3";
import { tickerItems } from "@/lib/site/ticker";
import { PlayMoneyFooter } from "@/components/ui/PlayMoneyFooter";
import { StatusBanner } from "@/components/ui/StatusBanner";
import { WalletRoot } from "@/components/WalletRoot";
import { SmoothScroll } from "@/components/site/SmoothScroll";
import { Cursor } from "@/components/site/Cursor";
import { Paper } from "@/components/site/Paper";
import "./globals.css";
import "../styles/site-v3.css";
import "../styles/polish.css";

// DESIGN.md v5 type: Geist for narrative text, Geist Mono for labels and figures. --font-pixel (styles/tokens.css) aliases the mono.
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
    { media: "(prefers-color-scheme: light)", color: "#EEEBE5" },
    { media: "(prefers-color-scheme: dark)", color: "#121318" },
  ],
};

/** Awaited inside its own Suspense boundary so the shell (and the first-visit overlay) streams before the feed data arrives. */
async function TickerSlot() {
  const ticker = await tickerItems();
  return <Ticker items={ticker.items} status={ticker.status} />;
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: [themeScript, motionScript, preloadGateScript].join(";") }} />
        <style dangerouslySetInnerHTML={{ __html: preloadCriticalCss }} />
      </head>
      <body className="flex min-h-dvh flex-col antialiased">
        {/* Global layers: direct children of body (Paper's difference blend needs it). Stack order lives in styles/tokens.css. */}
        <SmoothScroll />
        <Preloader />
        <a href="#main" className="skip-link">Skip to content</a>
        <Suspense fallback={null}>
          <RouteProgress />
        </Suspense>
        <StatusBanner />
        {/* 32 px is the strip's fixed height (.bf .ticker), so the placeholder does not shift the page when the feed arrives. */}
        <div className="bf">
          <Suspense fallback={<div aria-hidden="true" style={{ height: 32 }} />}>
            <TickerSlot />
          </Suspense>
        </div>
        <WatchParty />
        <div id="main" tabIndex={-1} className="flex-1 focus:outline-none">{children}</div>
        <PlayMoneyFooter />
        <WalletRoot />
        <Paper />
        <Cursor />
      </body>
    </html>
  );
}
