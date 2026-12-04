# Phase 3: delivery dates, pickup, checkout and stock reservation

**Status:** done, 2026-12-04. Orders are created **unpaid**; payment is Phase 4.

## Goal
A shopper sees when something can arrive, chooses delivery or showroom pickup, and places an order that holds the
stock, without ever selling the same piece twice.

## What was built

| Part | Files | What it does |
|---|---|---|
| Delivery | `service.delivery`, `repo.delivery` | ZIP code → zone → warehouse, first free day, showrooms |
| Checkout | `service.checkout`, `repo.order` | Prices the cart, reserves, creates the order |
| Orders | `service.order`, `mapper.order` | Read, list, cancel, release unpaid ones |
| Demo data | `seed-demo.ts` | 6 ZIP codes, 2 showrooms |
| Web | ZIP check on the product page, `/checkout`, `/orders/[number]`, orders on `/account` | |

| Endpoint | Does |
|---|---|
| `GET /v1/delivery/estimate?postalCode&sku&quantity` | Date and fee, or why not |
| `GET /v1/stores?sku`, `GET /v1/showrooms` | Pickup choices |
| `POST /v1/checkout/quote` | Subtotal, delivery, tax, total, date for the cart |
| `POST /v1/checkout` | Creates the order; needs `Idempotency-Key` |
| `GET /v1/orders` (logged in), `GET /v1/orders/:number` | The buyer's own orders |
| `POST /v1/orders/:number/cancel` | Cancels an unpaid order |

## Rules
- **Date:** today (warehouse time zone) plus the zone's lead days, not a Sunday, with a free place (10 per day).
- **Fee:** per ZIP code. **Tax:** a flat 7% demo rate. **Pickup:** ready tomorrow, no fee.
- **Hold:** 15 minutes. A timer in the server releases unpaid orders every minute.

## How checkout stays correct

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant D as Postgres
  B->>A: POST /checkout (Idempotency-Key, total seen)
  A->>D: key used before? then give the same answer
  A->>A: price the cart from the database, compare totals
  rect rgb(240,240,240)
    Note over A,D: one transaction
    A->>D: claim the key
    A->>D: reserved + n, only if enough is free
    A->>D: booked + 1, only if the day has room
    A->>D: order, items, reservations, history
  end
  A-->>B: order number
```

| Problem | What stops it |
|---|---|
| Two buyers, one item | `UPDATE inventory … WHERE on_hand - reserved >= n`: check and take in one statement. The table also has `CHECK (reserved <= on_hand)` |
| Double click or retry | Idempotency key with a unique primary key; same key, other body: refused |
| Price changed meanwhile | The browser sends the total it showed; different: `409 PRICE_CHANGED` |
| A step fails halfway | One transaction: nothing is kept, and the key is free again |
| Deadlock between two carts | Rows are locked in the same order (by variant) |
| Pool exhaustion | Reading and pricing happen before the transaction |
| Released twice | The status changes only `WHERE status = 'PENDING_PAYMENT'` |
| Guessing order numbers | Only the account, or the guest cart that made it, can read an order; others get 404 |
| Catalog changes later | The order keeps its own copy of names, prices and address |

## Run it
The demo data changed, so load it once (it refuses after the first order exists):

```bash
cd apps/api && yarn db:seed
```

Then `yarn dev` in `apps/api` and `apps/web`. Delivery ZIP codes: 33321, 33301, 33304, 33060, 33401, 32801.

## Check it
`yarn lint && yarn typecheck && yarn test && yarn build` in each app. The tests include two buyers for the last
item, 30 checkouts at once, and the same key sent twice at once. The test run empties the orders of the **test**
database first.

## Not done yet
- Payment. The cart is **kept** until Phase 4 clears it after payment, so a shopper can place a second order for
  the same cart; each holds stock for 15 minutes.
- No rate limit yet: somebody could hold stock with many fake orders (Phase 7).
- A guest's order is reachable only with the same cart cookie: after logging in or out it is not. Email links come
  with Phase 5.
- Coupons, saved addresses, delivery time slots, split deliveries.

## Interview questions
1. Two people buy the last sofa at the same moment. What exactly stops the second one?
2. What is an idempotency key, and why is it saved in the same transaction as the order?
3. Why reserve stock instead of reducing `on_hand` at checkout?
4. Why does the order copy the product name and price?
5. Why is it bad to ask for a second database connection inside a transaction?
6. The server that releases unpaid orders runs twice. Why is that safe?
