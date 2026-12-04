import type { Metadata } from "next";
import Link from "next/link";
import { WebVitals } from "@/components/web-vitals";
import { HeaderAccount } from "@/components/header-account";
import { getCategories } from "@/lib/catalog";
import { SITE } from "@/lib/site";
import { Providers } from "@/store/providers";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3200"),
  title: { default: SITE.name, template: `%s | ${SITE.name}` },
  description: SITE.tagline,
  robots: { index: false }, // a demo must never show up in search results
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const categories = await getCategories();
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-white text-gray-900 antialiased">
        {/* Keyboard users can jump past the header (WCAG 2.4.1). */}
        <a href="#main" className="sr-only focus:not-sr-only focus:m-2 focus:rounded focus:bg-gray-900 focus:p-2 focus:text-white">
          Skip to content
        </a>
        <WebVitals />
        <Providers>
          <header className="border-b border-gray-200">
            <div className="mx-auto max-w-6xl px-4 py-3 text-center">
              <Link href="/" className="text-xl font-semibold tracking-widest uppercase">
                {SITE.name}
              </Link>
              <HeaderAccount />
            </div>
            <nav aria-label="Categories" className="bg-gray-50">
              <ul className="mx-auto flex max-w-6xl gap-5 overflow-x-auto px-4 py-2 text-sm whitespace-nowrap">
                {categories.map((c) => (
                  <li key={c.slug}>
                    <Link href={`/c/${c.slug}`} className="hover:underline">
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </header>
          <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
            {children}
          </main>
          <footer className="border-t border-gray-200 px-4 py-4 text-center text-sm text-gray-600">{SITE.disclaimer}</footer>
        </Providers>
      </body>
    </html>
  );
}
