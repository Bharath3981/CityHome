# Phase 8: admin, shipments, returns, reviews, wishlist, catalog import

**Status:** done for local running, 2026-12-04. The staff pages were not tried in a browser with a staff login;
the API behind them is covered by tests.

## Goal
Run the shop after the payment: send the goods, take them back, and keep the catalog right.

## What was built

| Part | API files | Web |
|---|---|---|
| Roles and permissions | `config/permissions`, `middleware.permission`, `route.admin` | Admin link, `/admin` |
| Orders and shipments | `service.fulfilment`, `repo.admin` | `/admin`, `/admin/orders/[number]` |
| Returns and refunds | `service.return` | Return form on the order page, `/admin/returns` |
| Reviews | `service.shopper`, `repo.shopper` | Product page, `/admin/reviews` |
| Wishlist | the same | Product page, account page |
| Catalog and CSV import | `service.catalog-admin`, `repo.catalog-admin` | `/admin/catalog` |
| Audit log | written with every staff change | `GET /v1/admin/audit` (no page yet) |

| Permission | STAFF | MANAGER, ADMIN |
|---|---|---|
| orders:read, orders:fulfil, reviews:moderate | yes | yes |
| orders:cancel, returns:decide, catalog:write, audit:read | | yes |

```mermaid
stateDiagram-v2
  CONFIRMED --> PREPARING
  PREPARING --> PARTIALLY_SHIPPED
  PREPARING --> SHIPPED
  PARTIALLY_SHIPPED --> SHIPPED
  SHIPPED --> DELIVERED
  CONFIRMED --> CANCELLED : refund
  PREPARING --> CANCELLED : refund
```

Return: REQUESTED → APPROVED or REJECTED → RECEIVED → REFUNDED.

## Ideas to explain
- **Check permissions, not role names,** and read the role from the database, so removing it works at once.
- **Lock the order row** (`SELECT … FOR UPDATE`): two clicks cannot ship, return or refund the same thing twice.
- **Refund with an idempotency key.** Stripe is called while the order is locked; if saving fails afterwards, trying
  again gets the same refund, not a second one. The price: a database connection waits for Stripe.
- **Refund amount:** the returned pieces plus their share of tax; the delivery fee is kept.
- **All-or-nothing import** with a dry run: one bad line changes nothing.
- **Cursor paging** for orders: new orders do not shift the pages.
- **Audit log in the same transaction:** no change without its record.
- Reviews only after delivery, one per product, shown after a check, with the first name only.

## Run it
Make an account in the shop, then in `apps/api`:

```bash
yarn staff:role you@example.test MANAGER
```

Reload the shop and open **Admin**. Try: take a paid order → Start preparing → Ship → Mark delivered; then, as the
buyer, ask for a return on the order page; then approve, receive and refund it under Returns. `yarn worker` writes
the emails to `.mail/`. Cancel and refund call Stripe (test mode), so keys are needed.

CSV example (prices in cents):

```text
sku,price_minor,compare_at_minor,on_hand
CH-1000-1,89900,119900,12
```

## What is not done
- Product questions and answers, coupons, making new products, images, deleting.
- No page for the audit log; roles are set by script only.
- The import changes existing SKUs only. Import from S3 files comes with AWS (Phase 10).
- A review a buyer sent does not show them "waiting" after reloading.
- Refunds made in the Stripe dashboard are not noticed (no `charge.refunded` webhook).

## Interview questions
1. Why check permissions instead of roles?
2. Two people click "Refund" at the same moment. What stops a double refund?
3. The refund succeeds at Stripe but the database commit fails. What happens?
4. Why lock a row (pessimistic) here, but use a version number for the cart (optimistic)?
5. Why is offset paging a problem for a list of orders?
6. How would you import a file with one million rows?
