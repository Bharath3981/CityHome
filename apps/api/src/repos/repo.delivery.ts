import type { Prisma } from "@prisma/client";
import { db } from "./repo.client.js";

export const findZone = (postalCode: string) => db.delivery_zone.findUnique({ where: { postal_code: postalCode }, include: { location: true } });
export const findShowrooms = () => db.location.findMany({ where: { kind: "SHOWROOM" }, orderBy: { name: "asc" }, include: { inventory: true } });
export const findShowroom = (id: string) => db.location.findFirst({ where: { id, kind: "SHOWROOM" }, include: { inventory: true } });
export const findDays = (warehouseId: string, from: Date, to: Date) => db.delivery_day.findMany({ where: { warehouse_id: warehouseId, day: { gte: from, lte: to } } });

// A day nobody has booked has no row yet. Booking creates it and then takes one place, only if one is left.
export async function bookDay(tx: Prisma.TransactionClient, warehouseId: string, day: string, capacity: number): Promise<boolean> {
  await tx.$executeRaw`INSERT INTO delivery_day (warehouse_id, day, capacity) VALUES (${warehouseId}::uuid, ${day}::date, ${capacity}) ON CONFLICT DO NOTHING`;
  const booked = await tx.$executeRaw`UPDATE delivery_day SET booked = booked + 1 WHERE warehouse_id = ${warehouseId}::uuid AND day = ${day}::date AND booked < capacity`;
  return booked === 1;
}

export const freeDay = (tx: Prisma.TransactionClient, warehouseId: string, day: Date) =>
  tx.delivery_day.updateMany({ where: { warehouse_id: warehouseId, day, booked: { gt: 0 } }, data: { booked: { decrement: 1 } } });
