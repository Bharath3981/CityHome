import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { ProductView } from "@/components/product-view";
import { ReviewSection } from "@/components/review-section";
import { getProduct } from "@/lib/catalog";

// Incremental Static Regeneration: a product page is built the first time somebody asks for it, then served from the
// cache and rebuilt at most once a minute. Nothing is built ahead of time.
export const revalidate = 60;
export const generateStaticParams = async () => [];

type Props = { params: Promise<{ number: string; slug: string }> };

const load = async (number: string) => (/^\d{1,9}$/.test(number) ? getProduct(Number(number)) : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await load((await params).number);
  if (!product) return {};
  return {
    title: product.name,
    description: product.description,
    alternates: { canonical: `/product/${product.number}/${product.slug}` },
  };
}

export default async function ProductPage({ params }: Props) {
  const { number, slug } = await params;
  const product = await load(number);
  if (!product) notFound();
  // the number finds the product; the words in the address are for people and search engines, and must be the right ones
  if (slug !== product.slug) permanentRedirect(`/product/${product.number}/${product.slug}`);

  const crumbs = [{ name: "Home", href: "/" }];
  product.breadcrumbs.forEach((c, i) => crumbs.push({ name: c.name, href: `/c/${product.breadcrumbs.slice(0, i + 1).map((x) => x.slug).join("/")}` }));
  const first = product.variants[0];

  return (
    <>
      <Breadcrumbs items={[...crumbs, { name: product.name }]} />
      <ProductView product={product} />
      <ReviewSection number={product.number} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: product.name,
          description: product.description,
          sku: first?.sku,
          brand: product.brand ? { "@type": "Brand", name: product.brand } : undefined,
          offers: first && { "@type": "Offer", price: (first.priceMinor / 100).toFixed(2), priceCurrency: first.currency },
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: new URL(c.href, process.env.SITE_URL ?? "http://localhost:3200").href })),
        }}
      />
    </>
  );
}
