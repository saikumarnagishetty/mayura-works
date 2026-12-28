import type { Metadata, Viewport } from "next";
import { Jost, Marcellus } from "next/font/google";
import { brand } from "@/content/site";
import { siteUrl } from "@/lib/env";
import "./globals.css";

const display = Marcellus({ subsets: ["latin", "latin-ext"], weight: "400", variable: "--font-marcellus", display: "swap" });
const text = Jost({ subsets: ["latin", "latin-ext"], variable: "--font-jost", display: "swap" });

const description =
  "MAYURA WORKS is a three-founder studio in India building websites, AI automation, voice agents, apps, films and marketing that help businesses grow.";
const cover = { url: "/og.jpg", width: 1200, height: 630, alt: "An Indian peacock lit in emerald and gold beside the words MAYURA WORKS" };

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "MAYURA WORKS: websites, AI and digital growth", template: "%s | MAYURA WORKS" },
  description,
  applicationName: brand.name,
  openGraph: { type: "website", siteName: brand.name, locale: "en_IN", title: `MAYURA WORKS. ${brand.tagline}`, description, images: [cover] },
  twitter: { card: "summary_large_image", title: `MAYURA WORKS. ${brand.tagline}`, description, images: ["/og.jpg"] },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#050706", colorScheme: "dark", viewportFit: "cover" };

/**
 * Runs before the first paint. Decides whether the opening film plays (home page, once per
 * session, never with reduced motion) so the page never flashes before it.
 */
const boot = `(function(){try{var d=document.documentElement,q=new URLSearchParams(location.search).get("quality"),
r=matchMedia("(prefers-reduced-motion: reduce)").matches||(navigator.connection&&navigator.connection.saveData);
if((r&&!q)||q==="static"){d.dataset.tier="static";return}
if(location.pathname==="/"&&!location.hash&&!sessionStorage.getItem("mw-intro"))d.dataset.intro="play"}catch(e){}})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${display.variable} ${text.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
