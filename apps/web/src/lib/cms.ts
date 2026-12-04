// The home page banner, editable in Builder.io without a release. Only plain values are read and shown as text, never
// HTML from the CMS. Without a key, or when Builder does not answer, the home page shows its own banner.
import "server-only";

export interface Banner {
  eyebrow: string;
  headline: string;
  link: { href: string; label: string } | null;
}

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

export function toBanner(response: unknown): Banner | null {
  const data = (response as { results?: { data?: Record<string, unknown> }[] } | null)?.results?.[0]?.data;
  const headline = text(data?.headline, 120);
  if (!data || !headline) return null;
  const href = text(data.linkUrl, 200);
  const label = text(data.linkLabel, 40);
  // a page of this shop only: "//other.site" and "/\other.site" would leave it
  const local = /^\/(?![/\\])[\w\-./?=&%]*$/.test(href);
  return { eyebrow: text(data.eyebrow, 40), headline, link: local && label ? { href, label } : null };
}

export async function getBanner(): Promise<Banner | null> {
  const key = process.env.BUILDER_PUBLIC_KEY;
  if (!key) return null;
  try {
    const url = `https://cdn.builder.io/api/v3/content/home-banner?apiKey=${encodeURIComponent(key)}&limit=1`;
    const res = await fetch(url, { next: { revalidate: 60 }, signal: AbortSignal.timeout(2000) });
    return res.ok ? toBanner(await res.json()) : null;
  } catch {
    return null;
  }
}
