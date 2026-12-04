import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: SITE.name, template: `%s | ${SITE.name}` },
  description: SITE.tagline,
  robots: { index: false }, // a demo must never show up in search results
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-white text-gray-900 antialiased">
        {/* Keyboard users can jump past the header (WCAG 2.4.1). */}
        <a href="#main" className="sr-only focus:not-sr-only focus:m-2 focus:rounded focus:bg-red-700 focus:p-2 focus:text-white">
          Skip to content
        </a>
        <header className="border-b border-gray-200">
          <nav aria-label="Main" className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
            <Link href="/" className="text-lg font-semibold text-red-700">
              {SITE.name}
            </Link>
          </nav>
        </header>
        <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
          {children}
        </main>
        <footer className="border-t border-gray-200 px-4 py-3 text-center text-sm text-gray-600">{SITE.disclaimer}</footer>
      </body>
    </html>
  );
}
