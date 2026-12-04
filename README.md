# City Home (learning demo)

A furniture and home store built to learn e-commerce engineering: Next.js (App Router), Node.js, PostgreSQL and
Stripe test payments. It follows how cityhome.com works, with its own placeholder content. **Not affiliated with
CITY HOME; nothing is for sale.**

- [Architecture](docs/ARCHITECTURE.md)
- [Database schema](apps/api/prisma/migrations/20261204000000_init/migration.sql)
- [Phases and what each one built](docs/phases/README.md)

**Status:** Phase 10 (AWS code in `infra/`, not deployed, [PHASE-10](docs/phases/PHASE-10.md); [runbook](docs/RUNBOOK.md)) is written. Phase 9 (browser tests, accessibility, Web Vitals, tracing, [PHASE-9](docs/phases/PHASE-9.md)) is done. Phase 8 (admin, shipments, returns, reviews, wishlist, import, [PHASE-8](docs/phases/PHASE-8.md)) is done. Phase 7 (Redis cache and rate limits, [PHASE-7](docs/phases/PHASE-7.md)) is done; Phase 6 (search) is skipped for now. Phase 5 (queue, worker and order emails) is done; run `yarn worker` in `apps/api`. Phase 4 (Stripe test payments) is done. To take payments you need test keys and the Stripe listener: see [PHASE-4](docs/phases/PHASE-4.md).

## Run it

Needs Node 24 (`nvm use`), Yarn 1 and Docker.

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

| Service | Address |
|---|---|
| Web | http://localhost:3200 |
| API health | http://localhost:5200/v1/health |
| PostgreSQL | localhost:5434, database `cityhome` |
| Redis | localhost:6380 |
| ElasticMQ (queues) | localhost:9324 |
| DynamoDB Local | localhost:8100 (in memory: run `yarn cart:setup` in `apps/api` after it restarts) |

## Check it

In `apps/api` or `apps/web` (API tests need Postgres and DynamoDB Local running; they use their own database and cart table):

```bash
yarn lint && yarn typecheck && yarn test && yarn build
```
