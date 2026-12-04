# Phase 4: payments with Stripe (test mode)

**Status:** done, 2026-12-04. Run with real Stripe test keys: a successful card, 3-D Secure (both confirmed by the
real webhook), a declined card, and cancelling an order.

## Goal
A shopper pays for an order. The order is confirmed only when Stripe says the money arrived, exactly once.

## What was built

| Part | Files | What it does |
|---|---|---|
| Gateway | `adapters/adapter.payment` | The only code that calls Stripe; tests swap in a fake |
| Payment | `service.payment`, `repo.payment` | Start a payment, handle webhooks, refund late payments |
| Orders | `service.order`, `repo.order` | Cancel the Stripe payment before releasing; sell the held stock |
| Web | `components/payment-section`, `order-view` | Payment Element, waiting for confirmation |

| Endpoint | Does |
|---|---|
| `POST /v1/orders/:number/pay` | Returns the `clientSecret` for this order |
| `POST /v1/webhooks/stripe` | Called by Stripe; verified by signature |

## The flow

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant S as Stripe
  participant D as Postgres
  B->>A: pay order 12
  A->>S: create PaymentIntent (order total, idempotency key)
  A-->>B: clientSecret
  B->>S: card details, typed into Stripe's own frame
  S-->>B: redirect back to /orders/12 (not proof)
  S->>A: webhook payment_intent.succeeded (signed)
  A->>D: order CONFIRMED, stock sold, outbox row
  B->>A: asks every 2 s until CONFIRMED
```

## Why it is safe

| Risk | Protection |
|---|---|
| Card data on our servers (PCI) | The card fields are Stripe's; we never see the number |
| Browser changes the amount | The amount is read from the order |
| Fake webhook | Signature checked over the raw bytes |
| Same event twice, or two events | Events are stored once; the order changes only `WHERE status = 'PENDING_PAYMENT'` |
| Events out of order | "failed" never overwrites "succeeded" |
| Amount differs | Not confirmed, logged |
| Double charge | One PaymentIntent per order (idempotency key) |
| Hold expires while paying | The intent is cancelled before the release; if Stripe refuses, the order is kept |
| Money arrives for a cancelled order | Refunded automatically, once |
| Our handler fails | We answer with an error and Stripe sends the event again |

After payment the ordered quantities leave the cart; items added meanwhile stay.

## Turn it on
1. In the Stripe Dashboard, **test mode**, copy the publishable and secret test keys.
2. Put them in `apps/api/.env` (git ignores it), as `STRIPE_PUBLISHABLE_KEY` and `STRIPE_SECRET_KEY`.
3. Install the Stripe CLI, run `stripe login`, then keep this running:

```bash
stripe listen --forward-to localhost:5200/v1/webhooks/stripe
```

4. Copy the `whsec_…` it prints into `apps/api/.env` as `STRIPE_WEBHOOK_SECRET`, and restart the API.
5. Order something and pay with card `4242 4242 4242 4242`, any future date and any CVC.
   `4000 0000 0000 0002` is declined; `4000 0025 0000 3155` asks for 3-D Secure.

A live key stops the server at start-up.

## Check it
`yarn lint && yarn typecheck && yarn test && yarn build` in each app. Tests sign their own webhooks; nothing is sent
to Stripe.

## Not done yet
- The payment's method type (card, bank…) is not recorded when several methods are switched on.
- The Payment Element offers every method switched on in the Stripe Dashboard (bank, wallets, pay later). Slow
  methods stay "processing"; the page does not explain that yet. Keep only cards on while learning.
- Emails: the `outbox` row is written but nothing reads it (Phase 5).
- A failed card keeps the order waiting; the `PAYMENT_FAILED` state is not used.
- If emptying the cart fails after payment, it is only logged.
- No check against Stripe for a webhook that never arrives (a reconciliation job).
- Staff refunds and returns (Phase 8). No Content-Security-Policy on the web app yet.

## Interview questions
1. Why is the webhook, not the redirect, the proof of payment?
2. How do you handle the same webhook delivered twice?
3. Why does the signature check need the raw body?
4. What happens if the stock hold expires while the customer is doing 3-D Secure?
5. How does the Payment Element reduce your PCI scope?
6. What is the outbox row for, and why write it in the same transaction?
