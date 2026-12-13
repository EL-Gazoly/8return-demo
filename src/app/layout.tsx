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
        <div className="bg-indigo-600 px-4 py-1.5 text-center text-xs font-medium text-white">
          Demo only: sample data, not a real shop.
        </div>
        <header className="sticky top-0 z-10 border-b border-zinc-200/80 bg-white/80 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
            <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <span className="flex items-center rounded-lg bg-[#051923] px-3 py-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/8returns_Logo.svg" alt="8returns" width={105} height={18} className="h-[18px] w-auto" />
              </span>
              <span className="hidden text-base sm:inline">Returns portal</span>
            </Link>
            <nav className="flex gap-1 text-sm text-zinc-600">
              <Link href="/" className="rounded-md px-3 py-1.5 hover:bg-zinc-100 hover:text-zinc-900">Withdraw or track</Link>
              <Link href="/ops" className="rounded-md px-3 py-1.5 hover:bg-zinc-100 hover:text-zinc-900">Merchant operations</Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8">{children}</main>
        <footer className="border-t border-zinc-200 py-4 text-center text-xs text-zinc-500">
          Demo shop. Withdrawal function under Art. 11a of Directive 2011/83/EU.
          <br />
          Created by Adham ElGazoly.
        </footer>
      </body>
    </html>
  );
}
