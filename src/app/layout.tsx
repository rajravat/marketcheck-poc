import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import DebugOverlay from "@/components/debug-overlay";
import "./globals.css";

const metadata: Metadata = {
  title: { default: "Motorlane | Find your next chapter", template: "%s | Motorlane" },
  description: "A simpler way to discover your next car. Explore UK sample inventory, refine your search and keep a local shortlist.",
};

function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en-GB"
    >
      <body><a className="skip-link" href="#main">Skip to content</a><div className="demo-banner"><span className="demo-dot" /> SANDBOX EXPERIENCE <span className="banner-divider">/</span> Sample inventory from Marketcheck. Not live availability.</div>
        <header className="site-header"><Link href="/" className="logo" aria-label="Motorlane home"><span className="logo-mark" aria-hidden="true">m<span>↗</span></span>motorlane<span className="logo-dot">.</span></Link><nav aria-label="Main navigation"><Link href="/cars">Find a car</Link><Link href="/favourites" className="nav-saved"><span aria-hidden="true">♡</span> Saved cars</Link></nav></header>
        {children}<footer className="site-footer"><Link href="/" className="logo">motorlane<span className="logo-dot">.</span></Link><p>A fresh start, a different road.</p><span>UK sample inventory · Powered by Marketcheck</span></footer>
        {process.env.DEBUG_OVERLAY !== "false" && <Suspense fallback={null}><DebugOverlay /></Suspense>}
      </body>
    </html>
  );
}
export { metadata };
export default RootLayout;
