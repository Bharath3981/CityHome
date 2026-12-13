# Architecture as built (2026-12-04)

[ARCHITECTURE.md](ARCHITECTURE.md) is the first design. This page describes what the code does now.

## Overview

![Architecture](diagrams/architecture.png)

## One order, step by step

![Sequence](diagrams/sequence-order.png)

In the diagram, browser calls to the API go through the web server's `/api/*` rewrite (not drawn as a hop).

## Parts

| Folder | What it is |
|---|---|
| `apps/web` | Next.js App Router. Server Components for the shop pages; client components with RTK Query for cart, checkout, account and admin |
| `apps/api` | Express, layered: routes, controllers, services, repos, DTOs. Adapters hide Stripe, queue and email. `worker.ts` locally, `lambda/` for AWS |
| `infra` | AWS CDK stack (not deployed) |
| `e2e` | Playwright and accessibility tests |

## Where data lives

| Store | Holds | Why there |
|---|---|---|
| PostgreSQL | Catalog, stock, users, orders, payments, outbox, audit | Transactions and constraints; the source of truth |
| DynamoDB | Carts | Looked up by one key, short-lived |
| Redis | Catalog cache, rate limit counters | May be lost at any time |

## Rules that keep it correct
- The server calculates every price. The cart stores no prices.
- One database transaction creates the order and holds the stock; unpaid after 15 minutes, it is released.
- Stripe's signed webhook, not the browser, says that money arrived.
- Events are written to the outbox in the same transaction as the change; consumers cope with repeats.
- Staff actions check a permission, lock the order row and write the audit log.

## Not there
Elasticsearch search, an AWS deployment, AWS hosting for the web app, CloudFront and WAF.
