# Phase 1: catalog

**Status:** done, 2026-12-04.

## Goal
A shopper can browse: home page, categories with filters, and product pages with colors and stock. No cart yet.

## What was built

| Part | Files | What it does |
|---|---|---|
| Database | `apps/api/prisma/migrations/…_init` | The 30 tables of the design, applied as the first migration. `schema.prisma` was generated from it |
| Demo data | `prisma/demo-data.json`, `prisma/seed-demo.ts` | 13 categories, 22 invented products, 46 color variants, one warehouse with stock |
| Pictures | `apps/web/public/media/*.svg` | Our own simple drawings |
| API | `route.catalog.ts` → controller → service → repo → mapper | The endpoints below, and `GET /v1/health/ready` |
| Pages | `app/page.tsx`, `app/c/[...category]`, `app/product/[number]/[slug]` | Home, category, product, not-found and error pages |

| Endpoint | Answers | Cache |
|---|---|---|
| `GET /v1/categories` | The category tree | 5 min |
| `GET /v1/products?category&color&brand&maxPrice&inStock&deals&sort&page` | Cards, total, filter choices | 1 min |
| `GET /v1/products/:number` | One product with its variants | 1 min |
| `GET /v1/products/:number/availability` | Per SKU: available, low stock | never |

## How a product page is built

```mermaid
sequenceDiagram
  participant B as Browser
  participant N as Next.js
  participant A as API
  participant D as Postgres
  B->>N: GET /product/1/harlow-3-seat-sofa
  N->>A: GET /v1/products/1 (cached 60 s)
  A->>D: product, variants, media
  N-->>B: HTML (cached 60 s: ISR)
  B->>A: GET /api/v1/products/1/availability (through Next.js)
  A->>D: stock now
  A-->>B: available or not, never cached
```

## Design points worth explaining
- **Variant is what you buy.** Each color has its own SKU, price and stock; the product holds the shared text.
- **Cache the stable part only.** The page is ISR; stock is fetched in the browser so it is never old.
- **Rendering by page:** home and category pages render per request with cached data; product pages are ISR.
- **Filters live in the address** and use a plain GET form: shareable, server-rendered, works without JavaScript.
- **Filtering is per variant:** "navy under $800 in stock" needs one variant that passes all three.
- **Raw SQL for the list,** because it sorts by the lowest variant price. Every value is a bound parameter.
- **The number finds the product, the slug is for people.** A wrong slug redirects permanently (308).
- **Money is integer cents** from the database to the screen.
- **SEO:** canonical links (filtered pages point to the plain category), Product and Breadcrumb structured data.
- **Accessibility:** skip link, labelled filters, color choices as radio buttons with names, "Was" before old prices.
- **Stock numbers are not exposed,** only available or low.

## Run it

```bash
docker compose up -d
```

First time only:

```bash
cd apps/api && cp .env.example .env && yarn install && yarn db:setup
```

Then, in two terminals:

```bash
yarn --cwd apps/api dev
```

```bash
yarn --cwd apps/web install && yarn --cwd apps/web dev
```

Open <http://localhost:3200>.

## Check it
`yarn lint && yarn typecheck && yarn test && yarn build` in both apps. API tests use their own database,
`cityhome_test`, which they create and wipe. They need Postgres running.

Results when built: API 21 tests, web 6 tests, both builds pass. Pages checked in the browser.

## Changed from the design
- Product lists use page numbers, not cursors: they sort by price and need linkable pages.

## Not done yet
- No cart (Phase 2), delivery date or "see it in store" (Phase 3), search (Phase 6).
- No reviews or questions on the product page (Phase 8). No OpenAPI documentation yet.
- No real photographs, so Next.js image optimisation is not exercised; Web Vitals are measured in Phase 9.
- The monthly price is an example calculation, not a financing offer.

## Interview questions
1. Which of these pages use ISR, and why not the category page?
2. How do you keep stock fresh on a cached product page?
3. Why is stock and price on the variant and not on the product?
4. A shopper filters "navy, in stock". How can a naive query give a wrong result?
5. Why does a filtered category page set its canonical link to the unfiltered one?
6. `OFFSET` pagination: when does it become slow, and what replaces it?
