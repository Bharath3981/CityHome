import type { Metadata } from "next";
import { CheckoutForm } from "@/components/checkout-form";

export const metadata: Metadata = { title: "Checkout" };

export default function CheckoutPage() {
  return (
    <>
      <h1 className="mb-4 text-2xl font-semibold">Checkout</h1>
      <CheckoutForm />
    </>
  );
}
