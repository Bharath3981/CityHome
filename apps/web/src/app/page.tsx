import Link from "next/link";
import { connection } from "next/server";
import { ProductCard } from "@/components/product-card";
import { getCategories, getProducts } from "@/lib/catalog";
import { getBanner } from "@/lib/cms";
import { SITE } from "@/lib/site";

export default async function HomePage() {
  await connection(); // rendered per request (the build needs no API); the data itself is cached for a minute
  const [categories, deals, banner] = await Promise.all([getCategories(), getProducts(new URLSearchParams({ deals: "true", pageSize: "8" })), getBanner()]);

  return (
    <div className="space-y-10">
      <section className="rounded-xl bg-stone-900 px-6 py-12 text-white">
        <p className="text-sm uppercase tracking-widest text-stone-300">{banner ? banner.eyebrow : "Demo sale"}</p>
        <h1 className="mt-2 max-w-xl text-3xl font-bold">{banner?.headline ?? SITE.tagline}</h1>
        {banner?.link && (
          <Link href={banner.link.href} className="mt-4 inline-block rounded bg-white px-4 py-2 text-stone-900">
            {banner.link.label}
          </Link>
        )}
      </section>

      <section aria-labelledby="shop-by-room">
        <h2 id="shop-by-room" className="mb-3 text-xl font-semibold">
          Shop by category
        </h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {categories.map((c) => (
            <li key={c.slug}>
              <Link href={`/c/${c.slug}`} className="block rounded-lg border border-gray-200 px-4 py-6 text-center hover:bg-gray-50">
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="deals">
        <h2 id="deals" className="mb-3 text-xl font-semibold">
          On sale now
        </h2>
        <ul className="grid grid-cols-2 gap-5 md:grid-cols-4">
          {deals?.items.map((p, i) => (
            <li key={p.number}>
              <ProductCard product={p} priority={i < 2} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
