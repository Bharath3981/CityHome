import { fireEvent, render, screen } from "@testing-library/react";
import { Providers } from "@/store/providers";
import type { Product, ProductCardData } from "@/lib/types";
import { ProductCard } from "./product-card";
import { ProductView } from "./product-view";

const card: ProductCardData = {
  number: 7,
  name: "Test Sofa",
  slug: "test-sofa",
  brand: "Acme",
  priceMinor: 80000,
  compareAtMinor: 100000,
  currency: "USD",
  inStock: false,
  colors: [{ name: "Navy", hex: "#000080" }],
  image: { src: "/media/sofa-navy.svg", alt: "Test Sofa in Navy" },
};

const variant = (sku: string, color: string, priceMinor: number) => ({
  sku,
  color,
  colorHex: "#000000",
  priceMinor,
  compareAtMinor: null,
  currency: "USD",
  size: null,
  image: { src: `/media/${sku}.svg`, alt: `Test Sofa in ${color}` },
});

const product: Product = {
  number: 7,
  name: "Test Sofa",
  slug: "test-sofa",
  description: "A sofa.",
  brand: "Acme",
  collection: null,
  breadcrumbs: [],
  specs: { Material: "Fabric" },
  variants: [variant("A-1", "Navy", 80000), variant("A-2", "Oat", 90000)],
};

const answerStock = (body: unknown, ok = true) => {
  global.fetch = jest.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => body })) as unknown as typeof fetch;
};

describe("ProductCard", () => {
  it("links to the product and tells the old price, the discount and the stock", () => {
    render(<ProductCard product={card} />);
    expect(screen.getByRole("link", { name: "Test Sofa" })).toHaveAttribute("href", "/product/7/test-sofa");
    expect(screen.getByText("20% off")).toBeInTheDocument();
    expect(screen.getByText("Out of stock")).toBeInTheDocument();
    expect(screen.getByRole("img")).toHaveAccessibleName("Test Sofa in Navy");
  });
});

describe("ProductView", () => {
  it("changes the price, SKU, picture and stock with the color", async () => {
    answerStock({ variants: [{ sku: "A-1", available: true, lowStock: false }, { sku: "A-2", available: false, lowStock: false }] });
    render(<ProductView product={product} />, { wrapper: Providers });
    expect(await screen.findByText("In stock")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Oat" }));
    expect(screen.getByText("$900.00")).toBeInTheDocument();
    expect(screen.getByText(/SKU A-2/)).toBeInTheDocument();
    expect(screen.getByRole("img")).toHaveAccessibleName("Test Sofa in Oat");
    expect(screen.getByRole("status")).toHaveTextContent("Out of stock");
  });

  it("says when stock could not be checked", async () => {
    answerStock({}, false);
    render(<ProductView product={product} />, { wrapper: Providers });
    expect(await screen.findByText("Stock could not be checked")).toBeInTheDocument();
  });
});
