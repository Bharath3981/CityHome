import type { OrderDto } from "../dtos/dto.checkout.js";
import { AppError, NotFoundError } from "../errors/error.app.js";
import { paymentGateway } from "../adapters/adapter.payment.js";
import { toOrderDto } from "../mappers/mapper.order.js";
import * as deliveryRepo from "../repos/repo.delivery.js";
import * as orderRepo from "../repos/repo.order.js";
import * as paymentRepo from "../repos/repo.payment.js";

export interface Viewer {
  userId: string | null;
  scopes: string[];
}

// Order numbers are easy to guess, so knowing one is not enough. "Not yours" and "does not exist" answer the same.
export async function mine(viewer: Viewer, number: number) {
  const order = await orderRepo.findByNumber(number);
  if (order) {
    if (viewer.userId && order.user_id === viewer.userId) return order;
    for (const scope of viewer.scopes) if (await orderRepo.madeBy(scope, number)) return order;
  }
  throw new NotFoundError("There is no such order.");
}

export const get = async (viewer: Viewer, number: number): Promise<OrderDto> => toOrderDto(await mine(viewer, number));
export const list = async (userId: string): Promise<OrderDto[]> => (await orderRepo.findByUser(userId)).map(toOrderDto);

// Cancels an unpaid order and gives back its stock and delivery place. false: it was not waiting for payment any more.
async function release(orderId: string, note: string, userId: string | null): Promise<boolean> {
  // First make sure no money can still arrive: cancel the payment at Stripe. If that fails (paid, processing, or Stripe
  // unreachable) the order is left alone.
  const gateway = paymentGateway();
  if (gateway) {
    for (const payment of await paymentRepo.findOpen(orderId)) {
      try {
        await gateway.cancelIntent(payment.stripe_payment_intent_id);
      } catch {
        return false;
      }
      await paymentRepo.setStatusUnlessSucceeded(payment.stripe_payment_intent_id, "CANCELLED");
    }
  }
  return orderRepo.transaction(async (tx) => {
    if (!(await orderRepo.claimCancel(tx, orderId, note, userId))) return false;
    for (const r of await orderRepo.findHeld(tx, orderId)) await orderRepo.releaseStock(tx, r.location_id, r.variant_id, r.quantity);
    await orderRepo.markReleased(tx, orderId);
    await orderRepo.addOutbox(tx, orderId, "order.cancelled", {});
    const order = await orderRepo.findOrder(tx, orderId);
    if (order.fulfilment === "DELIVERY") await deliveryRepo.freeDay(tx, order.location_id, order.promised_date);
    return true;
  });
}

export async function cancel(viewer: Viewer, number: number): Promise<OrderDto> {
  const order = await mine(viewer, number);
  if (!(await release(order.id, "Cancelled by the shopper", viewer.userId))) throw new AppError(409, "CANNOT_CANCEL", "This order can no longer be cancelled here.");
  return get(viewer, number);
}

export async function releaseExpired(now = new Date()): Promise<number> {
  let released = 0;
  for (const { id } of await orderRepo.findExpired(now)) if (await release(id, "Not paid in time", null)) released++;
  return released;
}
