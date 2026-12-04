# City Home: architecture (design version 1)

A **learning demo** of a furniture and home store that works the way cityhome.com does, and covers the Lead Ecommerce
Engineer job description. It has its own placeholder content: **no logo, photos or text from the real site**.
It is not published, takes no real payments, and tells search engines not to index it.

Built so far: see [phases](phases/README.md). Database: [first migration](../apps/api/prisma/migrations/20261204000000_init/migration.sql).

## 1. What was observed on the real site (2026-12-04, from the browser only)

| Area | Real site | Our demo |
|---|---|---|
| Frontend | Next.js **Pages Router**, server-rendered | Next.js **App Router** (the job asks for it) |
| Addresses | `/product/<number>/<slug>`, `/catalogsearch/result?q=` | The same shapes |
| CMS | Builder.io | Builder.io for the home page (last phase) |
| Search | Constructor.io | Elasticsearch (the job asks for it) |
| Payments | Affirm, wallets, fraud screening | Stripe test mode, including Affirm; no fraud vendor |
| Releases | Feature flags | Feature flags |

Their back end is not visible from outside. Everything behind the API below is our own design.

## 2. What the shop does

- Home with deals and categories: Furniture, Mattresses, Home Decor, Outdoor, Appliances, Electronics, Storage,
  Kitchen and Bath, Smart Home.
- Category and search pages with filters (color, material, price, brand, in stock) and sorting; search suggestions.
- Product page: image gallery, color variants (one SKU each), struck-through price, monthly financing line,
  estimated delivery date by ZIP code, "see it in store", description, specifications, reviews and questions.
- Cart, coupons, guest or signed-in checkout, delivery or store pickup, payment, order tracking.
- Returns, wishlist.
- Staff: catalog, stock, orders and shipments, refunds, returns, review approval, audit log.

## 3. Big picture

```mermaid
flowchart LR
  B["Browser"] --> CF["CloudFront + WAF"]
  CF --> WEB["Next.js web (App Router)"]
  CF --> GW["API Gateway"]
  WEB --> API["Node.js API"]
  GW --> API
  API --> PG[("PostgreSQL")]
  API --> RD[("Redis")]
  API --> DDB[("DynamoDB: carts")]
  API --> ES[("Elasticsearch")]
  API --> ST["Stripe"]
  ST -- webhooks --> GW
  PG -- outbox --> EB["EventBridge"]
  EB --> Q["SQS queues + DLQs"]
  Q --> W["Lambda workers"]
  EB --> SF["Step Functions: order fulfilment"]
  W --> SES["SES email"]
  W --> ES
  S3["S3: images, catalog import"] --> W
```

## 4. Repository layout

```
CityHome/
  apps/web        Next.js, TypeScript, Tailwind; Redux Toolkit + RTK Query from Phase 2
  apps/api        Express + TypeScript (routes, controllers, services, repos, dtos), Prisma
  apps/workers    Lambda handlers (Phase 5)
  infra           AWS CDK (Phase 10)
  e2e             Playwright (Phase 9)
  docs            This design, the schema and one document per phase
  docker-compose.yml
```

Each app has its own `package.json` and `yarn.lock`. The API is a **modular monolith** (catalog, delivery, cart,
checkout, orders, payments, inventory, admin). A module calls another through its service, never its tables.

## 5. Frontend routes

| Route | Rendering | Why |
|---|---|---|
| `/` | ISR | Read heavily, changes a few times a day |
| `/c/[...category]` | ISR, filters in the URL | SEO and shareable filtered pages |
| `/product/[number]/[slug]` | Static with revalidate on publish; price, stock and delivery date streamed | Cache what is stable, never what changes |
| `/catalogsearch/result?q=` | Dynamic Server Component | Depends on the query |
| `/cart`, `/checkout`, `/account`, `/orders` | Dynamic, never cached publicly | Per shopper |
| `/admin/*` | Client components with RTK Query | Interactive tools |

**State:** server pages fetch in Server Components. Cart and admin data use RTK Query. Redux slices hold only
client state (cart notice, later the chosen ZIP code). Filters and page numbers live in the URL.

**Quality bar:** WCAG 2.1 AA, semantic HTML, `next/image`, code splitting, LCP under 2.5 s, CLS under 0.1,
INP under 200 ms, canonical links, product and breadcrumb structured data.

## 6. API (REST, `/v1`)

| Area | Endpoints |
|---|---|
| Auth | register, login, refresh, logout, me |
| Catalog | `GET /categories`, `/products`, `/products/:number`, `/search`, `/search/suggest` |
| Delivery | `GET /delivery/estimate?postalCode=&sku=`, `GET /stores?sku=`, `GET /showrooms` |
| Cart | `GET /cart`, `POST/PATCH/DELETE /cart/items`, `POST /cart/coupon` |
| Checkout | `POST /checkout/quote`, `POST /checkout` (needs `Idempotency-Key`) |
| Orders | `GET /orders`, `/orders/:number`, cancel, return request |
| Reviews, wishlist | create and list |
| Payment | `POST /orders/:number/pay` |
| Webhooks | `POST /webhooks/stripe` |
| Admin | catalog, imports, stock, shipments, refunds, returns, reviews, audit |

Rules: Zod DTOs, OpenAPI docs, one error shape `{ code, message, details, requestId }`, page numbers for the catalog (cursors for orders and admin lists),
server-side permission checks, login in httpOnly cookies, CSRF protection on changing requests.

## 7. Data stores

| Store | Holds | Notes |
|---|---|---|
| PostgreSQL | Users, catalog, stock, orders, payments, outbox | Source of truth |
| DynamoDB | Carts: `pk = CART#u:<userId>` or `CART#g:<guestId>`, items, `version`, `ttl` | Guest cart merges at login |
| Redis | Catalog cache (cache-aside), rate limits | The shop must work without it, only slower |
| Elasticsearch | `products` index with facets | A copy; reindex into a new index, then swap the alias |
| S3 | Product media, import files | Served by CloudFront |

## 8. Delivery dates and stock

ZIP code → delivery zone → warehouse. The date is the first day, after the zone's lead days, on which the warehouse
has delivery capacity and the item is in stock. Checkout **reserves stock and books the day in one transaction**;
database rules refuse overselling and overbooking. Unpaid after 15 minutes: both are released.

## 9. Payments (Stripe)

**PaymentIntents with the Payment Element**: card fields belong to Stripe, so card data never reaches our servers.
**Charge at checkout** (automatic capture): furniture often ships after a card authorisation would have expired.
Cancellations and returns are refunds. Affirm and wallets come through the same element, subject to your Stripe account.

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant D as Postgres
  participant S as Stripe
  B->>A: POST /checkout (Idempotency-Key)
  A->>D: one transaction: order, reserve stock, book day
  A->>S: create PaymentIntent (same idempotency key)
  A-->>B: client_secret
  B->>S: confirm with Payment Element (3-D Secure if asked)
  S-->>A: webhook payment_intent.succeeded
  A->>D: verify signature, store event once, order CONFIRMED, consume reservation, outbox
  B->>A: success page reads the order state
```

- The server calculates every amount; the browser never sends a price.
- The webhook is the truth, not the browser's return. Duplicate and late events are ignored by checking state.
- Test mode only. Keys in `.env`, later Secrets Manager. Never in git.
- **Check first:** Stripe sign-up is restricted in India, as far as I know. Confirm you can get test keys (Phase 4).

## 10. Order life cycle

```mermaid
stateDiagram-v2
  [*] --> PENDING_PAYMENT
  PENDING_PAYMENT --> CONFIRMED : payment succeeded
  PENDING_PAYMENT --> PAYMENT_FAILED
  PENDING_PAYMENT --> CANCELLED : timeout
  CONFIRMED --> PREPARING
  CONFIRMED --> CANCELLED : refund
  PREPARING --> PARTIALLY_SHIPPED
  PREPARING --> SHIPPED
  PARTIALLY_SHIPPED --> SHIPPED
  SHIPPED --> DELIVERED
```

## 11. Events, security, observability, delivery

- **Transactional outbox** → EventBridge → SQS → idempotent workers, with backoff, jitter and a **DLQ** with an alarm.
- **Step Functions** drives fulfilment with compensation. **Batch** only for large reindex or import jobs.
- OWASP Top 10, parameterised queries, rate limits, CSP, IAM least privilege, Secrets Manager.
- Structured logs with request ids, OpenTelemetry traces, CloudWatch metrics and alarms, a runbook.
- Jest, React Testing Library, Supertest with a real Postgres, Playwright, and a two-buyers-one-item test.
- GitHub Actions gates, trunk-based development, feature flags, CDK.

## 12. Running and cost

Everything runs locally with Docker Compose; no AWS account is needed until Phase 10. AWS search, database, cache,
NAT and load balancers charge by the hour: set a budget alarm and destroy the stack when not demonstrating.

## 13. Decisions

Currency USD. API on AWS: Lambda behind API Gateway. Start with one warehouse and a few showrooms.
