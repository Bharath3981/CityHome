# Phases

One document per phase, written when the phase is built. It says what we build, why, how, how to check it,
what is left, and interview questions on it.

| Phase | Delivers | Job skills | Status | Document |
|---|---|---|---|---|
| 0 | Repository, local services, API and web skeletons, tests, CI | Trunk-based, CI gates | **Done** | [PHASE-0](PHASE-0.md) |
| 1 | Schema, demo data, catalog API, home, category and product pages | Next.js, PostgreSQL, SEO | **Done** | [PHASE-1](PHASE-1.md) |
| 2 | Accounts, cart, Redux Toolkit and RTK Query | State management, DynamoDB | **Done** | [PHASE-2](PHASE-2.md) |
| 3 | ZIP code delivery dates, store pickup, checkout, stock reservation | E-commerce domain, concurrency | **Done** | [PHASE-3](PHASE-3.md) |
| 4 | Stripe test payments, webhooks, order states | Payments, idempotency, PCI | **Done** | [PHASE-4](PHASE-4.md) |
| 5 | Outbox, queues, workers, emails, Step Functions | Event-driven | **Done** locally | [PHASE-5](PHASE-5.md) |
| 6 | Search, suggestions, filters, reindexing | Elasticsearch | Skipped for now | |
| 7 | Caching and rate limits | Redis | **Done** locally | [PHASE-7](PHASE-7.md) |
| 8 | Admin, shipments, returns, reviews, wishlist, catalog import | Ownership of real flows | **Done** locally | [PHASE-8](PHASE-8.md) |
| 9 | Accessibility, Web Vitals, Playwright, tracing | Quality, observability | **Done** locally | [PHASE-9](PHASE-9.md) |
| 10 | AWS with CDK, alarms, runbook, Builder.io home page | AWS, IaC, CMS | **Code done**, not deployed | [PHASE-10](PHASE-10.md) |

Phases 0 to 4 already make a demo with a real payment flow.
