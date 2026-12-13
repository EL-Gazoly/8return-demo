import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { BRAND, siteUrl } from "@/lib/brand";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: `${BRAND.title} | Demo for 8returns`, template: "%s | Returns portal demo" },
  description: BRAND.description,
  applicationName: BRAND.siteName,
  openGraph: {
    type: "website",
    siteName: BRAND.siteName,
    title: `${BRAND.title} | Demo for 8returns`,
    description: BRAND.description,
    locale: "en",
  },
  twitter: {
    card: "summary_large_image",
    title: `${BRAND.title} | Demo for 8returns`,
    description: BRAND.description,
  },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: BRAND.navy };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <div className="bg-lime px-4 py-1.5 text-center text-xs font-medium text-navy">
          Demo only: sample data, not a real shop.
        </div>
        <header className="sticky top-0 z-10 bg-navy text-white">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
            <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/8returns_Logo.svg" alt="8returns" width={105} height={18} className="h-[18px] w-auto" />
              <span className="hidden border-l border-white/25 pl-3 text-base font-medium sm:inline">Returns portal</span>
            </Link>
            <nav className="flex items-center gap-2 text-sm text-white/75">
              <Link href="/" className="rounded-full px-4 py-2 hover:text-white">Withdraw or track</Link>
              <Link href="/ops" className="rounded-full border-2 border-lime px-4 py-1.5 font-medium text-white hover:bg-lime hover:text-navy">Merchant operations</Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8">{children}</main>
        <footer className="bg-navy py-5 text-center text-xs text-white/60">
          Demo shop. Withdrawal function under Art. 11a of Directive 2011/83/EU.
          <br />
          Created by Adham ElGazoly.
        </footer>
      </body>
    </html>
  );
}
