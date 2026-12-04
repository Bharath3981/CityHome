"use client";

// The card fields are Stripe's own, in a frame from Stripe's address: card numbers never touch our page's code or our
// servers. That keeps the PCI duty as small as it can be.
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import type { Stripe } from "@stripe/stripe-js";
import { loadStripe } from "@stripe/stripe-js/pure";
import { useState } from "react";
import { formatMoney } from "@/lib/money";
import { errorMessage, usePayMutation } from "@/store/api";

let stripePromise: Promise<Stripe | null> | undefined; // Stripe.js is downloaded once, and only when somebody pays

function CardForm({ number, amount }: Readonly<{ number: number; amount: string }>) {
  const stripe = useStripe();
  const elements = useElements();
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!stripe || !elements) return;
    setBusy(true);
    setProblem(null);
    // On success the browser leaves for return_url. We only get here again if something went wrong.
    const { error } = await stripe.confirmPayment({ elements, confirmParams: { return_url: `${window.location.origin}/orders/${number}` } });
    setProblem(error?.message ?? "The payment did not go through.");
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <PaymentElement />
      {problem && (
        <p role="alert" className="text-sm text-red-700">
          {problem}
        </p>
      )}
      <button type="submit" disabled={!stripe || busy} className="w-full rounded bg-gray-900 px-4 py-3 text-white disabled:bg-gray-300 disabled:text-gray-700">
        {busy ? "Paying…" : `Pay ${amount}`}
      </button>
    </form>
  );
}

export function PaymentSection({ number, totalMinor, currency }: Readonly<{ number: number; totalMinor: number; currency: string }>) {
  const [pay, { data, error, isLoading }] = usePayMutation();

  return (
    <section aria-label="Payment" className="space-y-3 rounded border border-gray-200 p-4">
      {!data && (
        <button type="button" disabled={isLoading} onClick={() => pay(number)} className="w-full rounded bg-gray-900 px-4 py-3 text-white">
          {isLoading ? "Opening payment…" : "Pay now"}
        </button>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {errorMessage(error)}
        </p>
      )}
      {data && (
        <Elements stripe={(stripePromise ??= loadStripe(data.publishableKey))} options={{ clientSecret: data.clientSecret }}>
          <CardForm number={number} amount={formatMoney(totalMinor, currency)} />
        </Elements>
      )}
      <p className="text-xs text-gray-600">Test mode: use Stripe&apos;s test cards only. No real money moves.</p>
    </section>
  );
}
