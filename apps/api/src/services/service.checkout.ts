// Turns a cart into an unpaid order. Every amount is calculated here from the database.
import { createHash } from "node:crypto";
import type { CheckoutBody, QuoteBody, QuoteDto } from "../dtos/dto.checkout.js";
import { AppError } from "../errors/error.app.js";
import * as cartRepo from "../repos/repo.cart.js";
import * as catalogRepo from "../repos/repo.catalog.js";
import * as deliveryRepo from "../repos/repo.delivery.js";
import * as orderRepo from "../repos/repo.order.js";
import * as userRepo from "../repos/repo.user.js";
import { asDate } from "./service.date.js";
import { DAY_CAPACITY, freeStock, openDays, pickupDate } from "./service.delivery.js";

export const HOLD_MINUTES = 15;
const TAX_PERCENT = 7; // a flat demo rate; a real shop asks a tax service

const outOfStock = (name: string) => new AppError(409, "OUT_OF_STOCK", `Not enough stock of ${name} for this choice.`);

type Destination = { fulfilment: "DELIVERY"; postalCode: string } | { fulfilment: "PICKUP"; storeId: string };

// Prices the cart for one destination: what it costs, from where, and on which days.
async function price(cartKey: string | null, destination: Destination) {
  const items = cartKey ? (await cartRepo.get(cartKey)).items : [];
  if (!items.length) throw new AppError(400, "CART_EMPTY", "The cart is empty.");
  const variants = await catalogRepo.findVariantsBySku(items.map((i) => i.sku));

  let locationId: string;
  let deliveryMinor = 0;
  let days: string[];
  if (destination.fulfilment === "DELIVERY") {
    const zone = await deliveryRepo.findZone(destination.postalCode);
    if (!zone) throw new AppError(400, "NOT_DELIVERABLE", "We do not deliver to this ZIP code yet.");
    [locationId, deliveryMinor, days] = [zone.warehouse_id, Number(zone.fee_minor), await openDays(zone)];
    if (!days.length) throw new AppError(409, "NO_DELIVERY_DAY", "No delivery day is free in the next weeks.");
  } else {
    const store = await deliveryRepo.findShowroom(destination.storeId);
    if (!store) throw new AppError(400, "UNKNOWN_STORE", "There is no such showroom.");
    [locationId, days] = [store.id, [pickupDate(store.timezone)]];
  }

  const lines = items.map((item) => {
    const v = variants.find((x) => x.sku === item.sku);
    if (!v) throw new AppError(409, "ITEM_GONE", `${item.sku} is no longer sold. Remove it from the cart.`);
    if (freeStock(v.inventory, locationId) < item.quantity) throw outOfStock(`${v.product.name} (${v.color_name})`);
    const unitPriceMinor = Number(v.price_minor);
    return { variantId: v.id, sku: v.sku, name: v.product.name, color: v.color_name, quantity: item.quantity, unitPriceMinor, lineTotalMinor: unitPriceMinor * item.quantity };
  });
  const subtotalMinor = lines.reduce((sum, l) => sum + l.lineTotalMinor, 0);
  const taxMinor = Math.round((subtotalMinor * TAX_PERCENT) / 100);
  return { locationId, days, lines, subtotalMinor, deliveryMinor, taxMinor, totalMinor: subtotalMinor + deliveryMinor + taxMinor };
}

export async function quote(cartKey: string | null, body: QuoteBody): Promise<QuoteDto> {
  const p = await price(cartKey, body);
  return {
    lines: p.lines.map(({ variantId: _hidden, ...line }) => line),
    subtotalMinor: p.subtotalMinor,
    deliveryMinor: p.deliveryMinor,
    taxMinor: p.taxMinor,
    totalMinor: p.totalMinor,
    currency: "USD",
    date: p.days[0]!,
  };
}

export interface Buyer {
  userId: string | null;
  scope: string; // who the idempotency key belongs to: the account, or the guest cart
  cartKey: string;
}

export async function checkout(buyer: Buyer, key: string, body: CheckoutBody): Promise<{ number: number }> {
  const requestHash = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  const email = buyer.userId ? (await userRepo.findById(buyer.userId))?.email : body.email;

  // The answer already given for this key, if any: the same request again gets the same answer, no second order.
  const earlierAnswer = async () => {
    const earlier = await orderRepo.findKey(buyer.scope, key);
    if (!earlier) return null;
    if (earlier.request_hash !== requestHash) throw new AppError(422, "KEY_REUSED", "This Idempotency-Key was used for another request.");
    return earlier.response as { number: number };
  };

  const done = await earlierAnswer();
  if (done) return done;
  try {
    return await place();
  } catch (error) {
    // the same request may have succeeded a moment ago, and taken the last item itself
    const answer = await earlierAnswer();
    if (answer) return answer;
    throw error;
  }

  async function place(): Promise<{ number: number }> {
    if (!email) throw new AppError(400, "EMAIL_NEEDED", "An email address is needed.");
    // Read and priced BEFORE the transaction: a transaction must not wait for a second connection of the pool.
    // The stock and the delivery place are still taken safely inside it.
    const p = await price(buyer.cartKey, body.fulfilment === "DELIVERY" ? { fulfilment: "DELIVERY", postalCode: body.address.postalCode } : body);
    if (p.totalMinor !== body.expectedTotalMinor) throw new AppError(409, "PRICE_CHANGED", "The total has changed. Please check it again.");

    return orderRepo.transaction(async (tx) => {
      // First, claim the key. A second request with it waits here, and a failure below frees it again.
      if (!(await orderRepo.claimKey(tx, buyer.scope, key, requestHash))) throw new AppError(409, "ALREADY_SENT", "This order is already being placed.");

      // Rows are always locked in the same order (by variant), so two checkouts cannot wait for each other for ever.
      const held = [...p.lines].sort((a, b) => a.variantId.localeCompare(b.variantId));
      for (const line of held) {
        if (!(await orderRepo.holdStock(tx, p.locationId, line.variantId, line.quantity))) throw outOfStock(`${line.name} (${line.color})`);
      }
      let day: string | undefined = p.days[0];
      if (body.fulfilment === "DELIVERY") {
        day = undefined;
        for (const candidate of p.days) {
          if (await deliveryRepo.bookDay(tx, p.locationId, candidate, DAY_CAPACITY)) {
            day = candidate;
            break;
          }
        }
        if (!day) throw new AppError(409, "NO_DELIVERY_DAY", "No delivery day is free in the next weeks.");
      }

      const expires = new Date(Date.now() + HOLD_MINUTES * 60_000);
      const order = await orderRepo.create(tx, {
        user_id: buyer.userId,
        email,
        fulfilment: body.fulfilment,
        location_id: p.locationId,
        promised_date: asDate(day!),
        delivery_address: body.fulfilment === "DELIVERY" ? body.address : undefined,
        subtotal_minor: p.subtotalMinor,
        delivery_minor: p.deliveryMinor,
        tax_minor: p.taxMinor,
        total_minor: p.totalMinor,
        // a copy of name and price: later changes of the catalog must not change an order
        order_item: {
          create: p.lines.map((l) => ({
            variant_id: l.variantId,
            sku: l.sku,
            name: `${l.name} (${l.color})`,
            unit_price_minor: l.unitPriceMinor,
            quantity: l.quantity,
            line_total_minor: l.lineTotalMinor,
          })),
        },
        stock_reservation: { create: held.map((l) => ({ location_id: p.locationId, variant_id: l.variantId, quantity: l.quantity, expires_at: expires })) },
        order_status_history: { create: { to_status: "PENDING_PAYMENT", changed_by: buyer.userId } },
      } as Parameters<typeof orderRepo.create>[1]);

      const response = { number: Number(order.number) };
      await orderRepo.saveResponse(tx, buyer.scope, key, response);
      return response;
    });
  }
}
