# Buying a product, step by step

One purchase from the first page to the confirmation email, as the code does it today.
Picture: [diagrams/purchase-flow.png](diagrams/purchase-flow.png).

All API paths start with `/v1`. The browser calls `/api/v1/...` on the web app (:3200), which forwards to the API
(:5200). Server-rendered pages call the API directly.

| Store | What it holds in this flow |
|---|---|
| PostgreSQL | products, stock, delivery days, orders, payments, webhook events, outbox |
| DynamoDB | the cart: SKU and quantity only |
| Redis | catalog cache and rate-limit counters |
| Stripe | the card, the PaymentIntent |

Inside the API every request goes route → middleware → controller → service → repo.

## Step 1. Find the product

There is **no search box** yet (search is Phase 6, skipped). The shopper browses categories and filters.

1. Home page: `GET /categories` for the menu, `GET /products?deals=true&pageSize=8` for the deals.
2. Category page `/c/...`: `GET /categories` and `GET /products?category=...` plus the chosen filters
   (`color`, `brand`, `maxPrice`, `inStock`, `sort`, `page`).
3. API: look in Redis (60 s). On a miss, query PostgreSQL (the category and its sub-categories, plus the filter counts)
   and store the answer in Redis.
4. The shopper sees product cards, filters and page links.

## Step 2. Open the product page `/product/<number>/<slug>`

1. `GET /products/:number`: product, brand, category, variants, images (Redis, else PostgreSQL). The page is cached
   for 60 s (ISR). A wrong slug redirects to the right one.
2. Then the browser asks for the parts that must be fresh or are personal:
   - `GET /products/:number/availability`: stock now, never cached
   - `GET /auth/me`, `GET /cart`
   - `GET /products/:number/reviews`, and `GET /wishlist` when logged in
   - `GET /delivery/estimate?postalCode&sku` after a ZIP code is entered: first free day and fee
   - `GET /stores?sku`: showrooms where it can be picked up

## Step 3. Add to cart

`POST /cart/items { sku, quantity }`

1. Check the request's origin; read the login cookie if there is one.
2. Whose cart? `CART#u:<userId>` when logged in, otherwise `CART#g:<random id>` from the `ch_cart` cookie.
3. PostgreSQL: the SKU must exist and be in stock.
4. DynamoDB: read the cart with its version → add the item → write **only if the version is unchanged**. If another tab
   wrote first, read again and retry (up to 10 times).
5. A new guest gets the `ch_cart` cookie (httpOnly, 30 days).
6. The answer is the whole cart. Names and prices come from PostgreSQL at this moment, not from DynamoDB.

Adding to the cart **does not reserve stock**. The cart page uses `GET /cart`, `PATCH /cart/items/:sku` and
`DELETE /cart/items/:sku`.

Failures: item not sold (404), `OUT_OF_STOCK`, `QUANTITY_LIMIT`, `CART_FULL`, `CART_BUSY`.

## Step 4. Checkout page `/checkout`

The **Checkout** button opens this page, not the account page. Guests can buy: they type an email address.
The shopper chooses delivery (address) or pickup (showroom, from `GET /showrooms`).

When the ZIP code or showroom is known: `POST /checkout/quote`

1. Rate limit (Redis).
2. Cart from DynamoDB; variants, stock and delivery zone from PostgreSQL.
3. Delivery day: after the zone's lead time, not a Sunday, not full (10 a day). Pickup: tomorrow.
4. Total = items + delivery fee + 7% tax.

The shopper sees lines, total and date. Nothing is saved or reserved.

Failures: `CART_EMPTY`, `NOT_DELIVERABLE`, `NO_DELIVERY_DAY`, `UNKNOWN_STORE`, `ITEM_GONE`, `OUT_OF_STOCK`.

## Step 5. Place the order

`POST /checkout` with header `Idempotency-Key`; body: email (guest), `expectedTotalMinor`, delivery address or showroom.

1. Rate limit (Redis).
2. Same key and same body as before? Return the same order number. No second order.
3. Price the cart again from the database. If the total differs from what the shopper saw: `PRICE_CHANGED`.
4. **One PostgreSQL transaction**:
   - claim the idempotency key
   - hold stock: `reserved = reserved + qty`, only if enough is free
   - book a place on the delivery day
   - create the order as `PENDING_PAYMENT`, with copies of names and prices
   - create stock reservations that expire in **15 minutes**, and the first status history row
5. Answer `201 { number }`; the browser goes to `/orders/<number>`.

No money has moved, Stripe has not been called, and the cart is still full.

## Step 6. Order page `/orders/<number>`

`GET /orders/:number` answers only the owner (the account, or the guest cart that made it); anyone else gets 404.
The shopper sees "waiting for payment", how long the items are held, **Pay now** and **Cancel order**.

## Step 7. Pay

1. **Pay now** → `POST /orders/:number/pay`. The API checks that the order is waiting and the items are still held.
2. API → Stripe: create a PaymentIntent for the **order's** total (or reuse the open one). Save a `payment` row.
3. Answer: `clientSecret` and `publishableKey`.
4. The browser loads Stripe.js and shows Stripe's card form (a frame from Stripe).
5. The shopper presses **Pay** → `stripe.confirmPayment()` goes **from the browser straight to Stripe**. Card numbers
   never reach our servers. The bank may ask for 3-D Secure.
6. Declined: a message appears, and the shopper can try again. Accepted: Stripe sends the browser back to
   `/orders/<number>`.

Test card: `4242 4242 4242 4242`, any future date, any CVC.

Failures: `PAYMENTS_NOT_CONFIGURED`, `NOT_PAYABLE`, `HOLD_EXPIRED`.

## Step 8. Webhook: Stripe tells our server

The browser coming back is **not proof of payment**. Only the signed webhook is.

`POST /webhooks/stripe` (locally forwarded by the Stripe CLI)

1. Verify the signature on the raw body.
2. Save the event id; an event that was already processed is ignored.
3. The amount received must equal the order total.
4. **One transaction**: payment `SUCCEEDED` → order `PENDING_PAYMENT` → `CONFIRMED` → held stock is taken for good
   (`on_hand` and `reserved` go down) → an `order.confirmed` row is written to the **outbox**.
5. Remove the bought items from the DynamoDB cart.
6. Mark the event processed and answer 200. On an error Stripe sends it again.

Meanwhile the order page asks `GET /orders/:number` every 2 seconds until it says **Confirmed**, then reloads the cart.

Special cases: a failed payment leaves the order waiting. Money that arrives for a cancelled order is refunded in full.

## Step 9. Confirmation email (in the background)

Needs `yarn worker` locally.

1. Publisher: reads unpublished outbox rows and sends them to the queue.
2. Consumer: receives the message → already processed? → loads the order → sends the email (locally a file in
   `.mail/`) → records it → deletes the message.
3. On failure it retries with growing delays; after 5 tries the message goes to the dead-letter queue.

## If the shopper does not pay

Every 60 s a sweeper looks for expired reservations: cancel the PaymentIntent at Stripe first → order `CANCELLED` →
release the stock and the delivery place → write `order.cancelled` to the outbox (email). **Cancel order** does the same.

## After the purchase

Staff prepare, ship and deliver the order (each step can send an email). The shopper can ask for a return from the
order page (`POST /orders/:number/returns`).

## Why it is built like this

| Problem | Answer in the code |
|---|---|
| Two people buy the last item | conditional `UPDATE` on stock inside the transaction |
| "Place order" pressed twice | `Idempotency-Key` |
| Two tabs change the cart | version check on the DynamoDB write |
| The browser lies about the price | the server calculates every amount |
| The browser closes after paying | the webhook confirms the order |
| Stripe sends an event twice | event id stored; confirm only from `PENDING_PAYMENT` |
| Order saved but event lost | outbox row in the same transaction |
