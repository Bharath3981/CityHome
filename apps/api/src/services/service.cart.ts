// The rules of the cart. The cart keeps SKU and quantity; names, prices and stock are read from the catalog each time.
import { MAX_LINES, MAX_PER_LINE, type CartDto, type CartLineDto } from "../dtos/dto.cart.js";
import { AppError, NotFoundError } from "../errors/error.app.js";
import * as cartRepo from "../repos/repo.cart.js";
import * as catalogRepo from "../repos/repo.catalog.js";

export const userCart = (userId: string) => `CART#u:${userId}`;
export const guestCart = (guestId: string) => `CART#g:${guestId}`;

type Change = (items: cartRepo.CartItem[]) => cartRepo.CartItem[];

// Read, change, write if unchanged; otherwise start again. So two tabs never silently undo each other.
async function change(pk: string, apply: Change): Promise<void> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const cart = await cartRepo.get(pk);
    if (await cartRepo.put(pk, apply(cart.items), cart.version)) return;
    await new Promise((resolve) => setTimeout(resolve, Math.random() * 20 * (attempt + 1))); // jitter
  }
  throw new AppError(409, "CART_BUSY", "The cart is being changed elsewhere. Please try again.");
}

const available = (inventory: { on_hand: number; reserved: number }[]) => inventory.reduce((sum, i) => sum + i.on_hand - i.reserved, 0);

export async function view(pk: string | null): Promise<CartDto> {
  const items = pk ? (await cartRepo.get(pk)).items : [];
  const variants = items.length ? await catalogRepo.findVariantsBySku(items.map((i) => i.sku)) : [];
  const lines: CartLineDto[] = items.flatMap((item) => {
    const v = variants.find((x) => x.sku === item.sku);
    if (!v) return []; // no longer sold: it simply is not shown
    const price = Number(v.price_minor);
    const media = v.product_media[0];
    return [
      {
        sku: v.sku,
        quantity: item.quantity,
        name: v.product.name,
        color: v.color_name,
        productNumber: Number(v.product.number),
        slug: v.product.slug,
        image: media ? { src: `/${media.s3_key}`, alt: media.alt_text } : null,
        unitPriceMinor: price,
        lineTotalMinor: price * item.quantity,
        available: available(v.inventory) >= item.quantity,
      },
    ];
  });
  return {
    lines,
    count: lines.reduce((sum, l) => sum + l.quantity, 0),
    subtotalMinor: lines.reduce((sum, l) => sum + l.lineTotalMinor, 0),
    currency: "USD",
  };
}

const tooMany = () => new AppError(400, "QUANTITY_LIMIT", `At most ${MAX_PER_LINE} of one item.`);

export async function addItem(pk: string, sku: string, quantity: number): Promise<void> {
  const [variant] = await catalogRepo.findVariantsBySku([sku]);
  if (!variant) throw new NotFoundError("This item is not sold.");
  if (available(variant.inventory) <= 0) throw new AppError(409, "OUT_OF_STOCK", "This item is out of stock.");
  await change(pk, (items) => {
    const found = items.find((i) => i.sku === sku);
    if (found && found.quantity + quantity > MAX_PER_LINE) throw tooMany();
    if (!found && items.length >= MAX_LINES) throw new AppError(400, "CART_FULL", "The cart is full.");
    return found ? items.map((i) => (i.sku === sku ? { sku, quantity: i.quantity + quantity } : i)) : [...items, { sku, quantity }];
  });
}

export async function setQuantity(pk: string, sku: string, quantity: number): Promise<void> {
  await change(pk, (items) => {
    if (!items.some((i) => i.sku === sku)) throw new NotFoundError("This item is not in the cart.");
    return items.map((i) => (i.sku === sku ? { sku, quantity } : i));
  });
}

export const removeItem = (pk: string, sku: string) => change(pk, (items) => items.filter((i) => i.sku !== sku));

// At login the guest's cart moves into the account's cart.
export async function mergeGuestCart(guestId: string, userId: string): Promise<void> {
  const guest = await cartRepo.take(guestCart(guestId)); // taken once, so it cannot be added twice
  if (!guest.length) return;
  await change(userCart(userId), (items) => {
    const merged = new Map(items.map((i) => [i.sku, i.quantity]));
    for (const i of guest) merged.set(i.sku, Math.min((merged.get(i.sku) ?? 0) + i.quantity, MAX_PER_LINE));
    return [...merged].slice(0, MAX_LINES).map(([sku, quantity]) => ({ sku, quantity }));
  });
}

// After payment: takes out what was bought. What was added meanwhile stays.
export const removeOrdered = (pk: string, lines: { sku: string; quantity: number }[]) =>
  change(pk, (items) => items.map((i) => ({ sku: i.sku, quantity: i.quantity - (lines.find((l) => l.sku === i.sku)?.quantity ?? 0) })).filter((i) => i.quantity > 0));
