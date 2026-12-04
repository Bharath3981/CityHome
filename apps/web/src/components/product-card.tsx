import Image from "next/image";
import Link from "next/link";
import type { ProductCardData } from "@/lib/types";
import { Price } from "./price";

export function ProductCard({ product, priority = false }: Readonly<{ product: ProductCardData; priority?: boolean }>) {
  return (
    <article className="group relative">
      <div className="overflow-hidden rounded-lg bg-stone-100">
        {product.image && (
          // unoptimized: these are small SVG drawings; real photographs would go through the image optimiser
          <Image src={product.image.src} alt={product.image.alt} width={400} height={300} unoptimized priority={priority} className="h-auto w-full" />
        )}
      </div>
      <h3 className="mt-2 text-sm font-medium">
        {/* the link covers the whole card, and its name is the product name */}
        <Link href={`/product/${product.number}/${product.slug}`} className="after:absolute after:inset-0 group-hover:underline">
          {product.name}
        </Link>
      </h3>
      <Price {...product} />
      <ul aria-label="Colors" className="mt-1 flex gap-1">
        {product.colors.map((c) => (
          <li key={c.name} title={c.name} className="size-4 rounded-full border border-gray-300" style={{ backgroundColor: c.hex ?? "#ccc" }}>
            <span className="sr-only">{c.name}</span>
          </li>
        ))}
      </ul>
      {!product.inStock && <p className="mt-1 text-sm text-gray-600">Out of stock</p>}
    </article>
  );
}
