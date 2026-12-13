import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Returns portal: withdraw from a contract",
  description: "Withdraw from an online purchase and track your withdrawal and return.",
};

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
              <span aria-hidden className="grid h-7 w-7 place-items-center rounded-lg bg-indigo-600 text-white">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></svg>
              </span>
              Returns portal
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
