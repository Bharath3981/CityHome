// Fills an empty (or demo) database with the invented catalog of demo-data.json. Running it again gives the same result.
// It REPLACES the catalog, so it refuses to run in production or once there are orders.
import type { PrismaClient } from "@prisma/client";
import data from "./demo-data.json" with { type: "json" };

export async function seedDemo(db: PrismaClient): Promise<void> {
  if (process.env.NODE_ENV === "production") throw new Error("The demo seed never runs in production.");
  if ((await db.customer_order.count()) > 0) throw new Error("There are orders in this database: the demo seed would break them.");

  await db.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe("TRUNCATE category, brand, collection, location RESTART IDENTITY CASCADE");

      const categoryIds = new Map<string, string>();
      for (const [position, c] of data.categories.entries()) {
        const row = await tx.category.create({
          data: { slug: c.slug, name: c.name, position, parent_id: c.parent ? categoryIds.get(c.parent)! : null },
        });
        categoryIds.set(c.slug, row.id);
      }

      const idByName = async (kind: "brand" | "collection", names: (string | null)[]) => {
        const ids = new Map<string, string>();
        for (const name of new Set(names.filter((n): n is string => n !== null))) {
          const row =
            kind === "brand"
              ? await tx.brand.create({ data: { name } })
              : await tx.collection.create({ data: { name, slug: name.toLowerCase() } });
          ids.set(name, row.id);
        }
        return ids;
      };
      const brandIds = await idByName("brand", data.products.map((p) => p.brand));
      const collectionIds = await idByName("collection", data.products.map((p) => p.collection));

      const warehouse = await tx.location.create({
        data: { kind: "WAREHOUSE", name: "Central Warehouse", postal_code: "33321", timezone: "America/New_York" },
      });

      // Where we deliver: exact ZIP codes, each with its lead time and fee.
      const zones: [string, number, number][] = [
        ["33321", 2, 4900],
        ["33301", 2, 4900],
        ["33304", 3, 4900],
        ["33060", 3, 6900],
        ["33401", 5, 9900],
        ["32801", 7, 12900],
      ];
      await tx.delivery_zone.createMany({
        data: zones.map(([postal_code, lead_days, fee_minor]) => ({ postal_code, lead_days, fee_minor, warehouse_id: warehouse.id })),
      });
      const showrooms: { id: string }[] = [];
      for (const [name, postal_code] of [["Sunrise Showroom", "33323"], ["Fort Lauderdale Showroom", "33304"]] as const) {
        showrooms.push(await tx.location.create({ data: { kind: "SHOWROOM", name, postal_code, timezone: "America/New_York" } }));
      }

      for (const p of data.products) {
        const product = await tx.product.create({
          data: {
            name: p.name,
            slug: p.slug,
            category_id: categoryIds.get(p.category)!,
            brand_id: brandIds.get(p.brand)!,
            collection_id: p.collection ? collectionIds.get(p.collection)! : null,
            description: p.description,
            specs: { Material: p.material, "Care instructions": "Wipe with a soft, dry cloth." },
            status: "PUBLISHED",
          },
        });
        for (const [position, v] of p.variants.entries()) {
          const variant = await tx.variant.create({
            data: {
              product_id: product.id,
              sku: v.sku,
              color_name: v.color,
              color_hex: v.hex,
              material: p.material,
              width_in: p.widthIn,
              height_in: p.heightIn,
              depth_in: p.depthIn,
              price_minor: p.priceMinor,
              compare_at_minor: p.compareAtMinor,
            },
          });
          await tx.product_media.create({
            data: { product_id: product.id, variant_id: variant.id, s3_key: v.image, alt_text: `${p.name} in ${v.color}`, position },
          });
          await tx.inventory.create({ data: { location_id: warehouse.id, variant_id: variant.id, on_hand: v.stock } });
          // Showrooms keep a few of the well stocked items, to be picked up.
          if (v.stock >= 8) {
            await tx.inventory.createMany({ data: showrooms.map((s) => ({ location_id: s.id, variant_id: variant.id, on_hand: 2 })) });
          }
        }
      }
    },
    { timeout: 60_000 },
  );
}
