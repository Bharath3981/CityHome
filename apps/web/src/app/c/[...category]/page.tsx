import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { FilterForm } from "@/components/filter-form";
import { ProductCard } from "@/components/product-card";
import { findCategory, getCategories, getProducts } from "@/lib/catalog";
import { apiQuery, pageHref, readFilters, type SearchParams } from "@/lib/filters";

type Props = { params: Promise<{ category: string[] }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params;
  const trail = findCategory(await getCategories(), category);
  const name = trail?.at(-1)?.name;
  // every filtered version points to the plain category page, so search engines see one page, not thousands
  return name ? { title: name, alternates: { canonical: `/c/${category.join("/")}` } } : {};
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { category } = await params;
  const filters = readFilters(await searchParams);
  const slug = category.at(-1)!;

  const [tree, list] = await Promise.all([getCategories(), getProducts(apiQuery(slug, filters))]);
  if (!list) notFound();
  const trail = findCategory(tree, category);
  if (tree.length && !trail) notFound(); // the slug exists, but not at this address

  const path = `/c/${category.join("/")}`;
  const current = trail?.at(-1);
  const pages = Math.max(1, Math.ceil(list.total / list.pageSize));

  return (
    <div>
      <Breadcrumbs
        items={[{ name: "Home", href: "/" }, ...(trail ?? []).map((c, i) => ({ name: c.name, href: i < (trail?.length ?? 0) - 1 ? `/c/${category.slice(0, i + 1).join("/")}` : undefined }))]}
      />
      <h1 className="text-2xl font-semibold">{current?.name ?? slug}</h1>
      <p className="mb-4 text-sm text-gray-600" role="status">
        {list.total} {list.total === 1 ? "product" : "products"}
      </p>

      {current && current.children.length > 0 && (
        <ul className="mb-5 flex flex-wrap gap-2">
          {current.children.map((c) => (
            <li key={c.slug}>
              <Link href={`${path}/${c.slug}`} className="inline-block rounded-full border border-gray-300 px-3 py-1 text-sm hover:bg-gray-50">
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="grid gap-8 md:grid-cols-[14rem_1fr]">
        <FilterForm path={path} filters={filters} facets={list.facets} />
        <div>
          {list.items.length === 0 ? (
            <p>Nothing matches these filters.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-5 lg:grid-cols-3">
              {list.items.map((p, i) => (
                <li key={p.number}>
                  <ProductCard product={p} priority={i < 2} />
                </li>
              ))}
            </ul>
          )}
          {pages > 1 && (
            <nav aria-label="Pages" className="mt-6 flex items-center justify-center gap-4 text-sm">
              {filters.page > 1 && (
                <Link href={pageHref(path, filters, filters.page - 1)} className="underline">
                  Previous
                </Link>
              )}
              <span>
                Page {filters.page} of {pages}
              </span>
              {filters.page < pages && (
                <Link href={pageHref(path, filters, filters.page + 1)} className="underline">
                  Next
                </Link>
              )}
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}
