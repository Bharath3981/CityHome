// The words for an order status. On its own, so that listing orders does not pull in the payment code.
export const STATUS: Record<string, string> = {
  PENDING_PAYMENT: "Waiting for payment",
  CANCELLED: "Cancelled",
  CONFIRMED: "Confirmed",
  PREPARING: "Being prepared",
  PARTIALLY_SHIPPED: "Partly shipped",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
};
