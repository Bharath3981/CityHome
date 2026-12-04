// When can it arrive, and where can it be picked up.
import { NotFoundError } from "../errors/error.app.js";
import * as catalogRepo from "../repos/repo.catalog.js";
import * as deliveryRepo from "../repos/repo.delivery.js";
import { addDays, asDate, dayText, isSunday, todayIn } from "./service.date.js";

export const DAY_CAPACITY = 10; // deliveries one warehouse can do in a day
const LOOK_AHEAD = 21;

// The days a delivery can still be booked, earliest first: after the lead time, not a Sunday, not full.
export async function openDays(zone: NonNullable<Awaited<ReturnType<typeof deliveryRepo.findZone>>>): Promise<string[]> {
  const first = addDays(todayIn(zone.location.timezone), Math.max(zone.lead_days, 1));
  const last = addDays(first, LOOK_AHEAD);
  const rows = await deliveryRepo.findDays(zone.warehouse_id, asDate(first), asDate(last));
  const full = new Set(rows.filter((r) => r.booked >= r.capacity).map((r) => dayText(r.day)));
  const days: string[] = [];
  for (let day = first; day <= last; day = addDays(day, 1)) if (!isSunday(day) && !full.has(day)) days.push(day);
  return days;
}

export const freeStock = (rows: { location_id: string; on_hand: number; reserved: number }[], locationId: string) =>
  rows.filter((r) => r.location_id === locationId).reduce((sum, r) => sum + r.on_hand - r.reserved, 0);

async function variantOrFail(sku: string) {
  const [variant] = await catalogRepo.findVariantsBySku([sku]);
  if (!variant) throw new NotFoundError("This item is not sold.");
  return variant;
}

export async function estimate(postalCode: string, sku: string, quantity: number) {
  const variant = await variantOrFail(sku);
  const zone = await deliveryRepo.findZone(postalCode);
  if (!zone) return { deliverable: false as const, reason: "We do not deliver to this ZIP code yet." };
  if (freeStock(variant.inventory, zone.warehouse_id) < quantity) return { deliverable: false as const, reason: "Not in stock for delivery." };
  const [date] = await openDays(zone);
  if (!date) return { deliverable: false as const, reason: "No delivery day is free in the next weeks." };
  return { deliverable: true as const, date, feeMinor: Number(zone.fee_minor) };
}

export const pickupDate = (timeZone: string) => addDays(todayIn(timeZone), 1);

export async function stores(sku: string) {
  const variant = await variantOrFail(sku);
  return (await deliveryRepo.findShowrooms()).map((s) => ({
    id: s.id,
    name: s.name,
    postalCode: s.postal_code,
    available: freeStock(variant.inventory, s.id) > 0,
    readyDate: pickupDate(s.timezone),
  }));
}

export const showrooms = async () => (await deliveryRepo.findShowrooms()).map((s) => ({ id: s.id, name: s.name, postalCode: s.postal_code }));
