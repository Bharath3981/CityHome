// Tells the buyer what happened to the order. A queue delivers "at least once", so this must cope with repeats.
import { z } from "zod";
import type { Mailer } from "../adapters/adapter.mail.js";
import * as orderRepo from "../repos/repo.order.js";
import * as outboxRepo from "../repos/repo.outbox.js";
import { dayText } from "../services/service.date.js";

const CONSUMER = "order-email";
const event = z.object({ id: z.string(), type: z.string(), orderId: z.string().uuid() });
const money = (minor: bigint) => `$${(Number(minor) / 100).toFixed(2)}`;

export async function orderEmail(body: string, send: Mailer): Promise<void> {
  const { id, type, orderId } = event.parse(JSON.parse(body)); // a broken message ends in the dead-letter queue
  if (await outboxRepo.wasProcessed(CONSUMER, id)) return;

  const order = await orderRepo.findById(orderId);
  if (!order) throw new Error(`event ${id}: there is no such order`);
  const number = Number(order.number);
  const items = order.order_item.map((i) => `  ${i.quantity} x ${i.name}`).join("\n");

  const text: Record<string, [string, string]> = {
    "order.confirmed": [
      `Order ${number} is confirmed`,
      `We have your payment of ${money(order.total_minor)}.\n\n${items}\n\n${order.fulfilment === "DELIVERY" ? "Delivery" : "Pickup"} on ${dayText(order.promised_date)}.`,
    ],
    "order.cancelled": [`Order ${number} was cancelled`, `Your order was cancelled.\n\n${items}`],
    "order.refunded": [`Order ${number}: your money is on its way back`, `Your payment arrived after the order was cancelled, so we refunded ${money(order.total_minor)}.`],
  };
  Object.assign(text, {
    "order.shipped": [`Order ${number} is on its way`, `Items of your order have been shipped.\n\n${items}`],
    "order.delivered": [`Order ${number} was delivered`, `We hope you like it. You can return items for 30 days.`],
    "order.cancelled_refunded": [`Order ${number} was cancelled and refunded`, `We cancelled your order and sent your money back.\n\n${items}`],
    "return.refunded": [`Order ${number}: your return is refunded`, `We received your return and sent the money back.`],
  } satisfies Record<string, [string, string]>);
  const chosen = text[type];
  // Sent first, recorded after: if we stop in between, the buyer gets it twice, which is better than never.
  if (chosen) await send({ to: order.email, subject: chosen[0], text: `${chosen[1]}\n\nCity Home is a learning demo. Nothing was really sold.` });
  await outboxRepo.markProcessed(CONSUMER, id);
}
