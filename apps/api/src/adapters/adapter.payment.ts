// The only file that talks to Stripe. The rest of the code knows this small interface, so tests can put a fake in place.
import Stripe from "stripe";
import { env } from "../config/env.js";

export interface Intent {
  id: string;
  clientSecret: string;
}

export interface PaymentEvent {
  id: string;
  type: string;
  intent: { id: string; orderId: string | null; amountReceived: number; methodType: string | null };
  raw: unknown;
}

export interface PaymentGateway {
  publishableKey: string;
  createIntent(input: { amountMinor: number; currency: string; orderId: string; email: string }): Promise<Intent>;
  getIntent(id: string): Promise<Intent>;
  cancelIntent(id: string): Promise<void>; // throws when the money is already taken or on its way
  // without options: everything. The key makes a repeated request give the money back only once.
  refund(intentId: string, part?: { amountMinor: number; key: string }): Promise<{ id: string }>;
}

const intentOf = (i: Stripe.PaymentIntent): Intent => ({ id: i.id, clientSecret: i.client_secret! });

function stripeGateway(secretKey: string, publishableKey: string): PaymentGateway {
  const stripe = new Stripe(secretKey, { timeout: 10_000, maxNetworkRetries: 2 });
  return {
    publishableKey,
    async createIntent({ amountMinor, currency, orderId, email }) {
      const intent = await stripe.paymentIntents.create(
        { amount: amountMinor, currency: currency.toLowerCase(), receipt_email: email, metadata: { order_id: orderId }, automatic_payment_methods: { enabled: true } },
        { idempotencyKey: `order-${orderId}` }, // asking twice gives the same intent, never two charges
      );
      return intentOf(intent);
    },
    getIntent: async (id) => intentOf(await stripe.paymentIntents.retrieve(id)),
    async cancelIntent(id) {
      await stripe.paymentIntents.cancel(id);
    },
    refund: async (intentId, part) =>
      stripe.refunds.create({ payment_intent: intentId, amount: part?.amountMinor }, { idempotencyKey: part?.key ?? `late-${intentId}` }),
  };
}

let gateway: PaymentGateway | null =
  env.STRIPE_SECRET_KEY && env.STRIPE_PUBLISHABLE_KEY ? stripeGateway(env.STRIPE_SECRET_KEY, env.STRIPE_PUBLISHABLE_KEY) : null;

export const paymentGateway = () => gateway; // null: no keys in this environment
export const replaceGateway = (fake: PaymentGateway | null) => {
  gateway = fake; // for tests
};

// Checking a signature needs no connection and no API key, only the webhook's secret. Throws on a false signature.
export function readEvent(body: Buffer, signature: string, secret: string): PaymentEvent {
  const event = new Stripe(env.STRIPE_SECRET_KEY ?? "sk_test_signature_check_only").webhooks.constructEvent(body, signature, secret);
  const object = event.data.object as Stripe.PaymentIntent;
  return {
    id: event.id,
    type: event.type,
    raw: event,
    intent: {
      id: object.id,
      orderId: object.metadata?.order_id ?? null,
      amountReceived: object.amount_received ?? 0,
      methodType: object.payment_method_types?.length === 1 ? object.payment_method_types[0]! : null,
    },
  };
}
