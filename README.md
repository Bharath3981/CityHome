# City Home (learning demo)

A furniture and home store built to learn e-commerce engineering: Next.js (App Router), Node.js, PostgreSQL and
Stripe test payments. It follows how cityhome.com works, with its own placeholder content. **Not affiliated with
CITY HOME; nothing is for sale.**

- [Architecture](docs/ARCHITECTURE.md)
- [Database schema](docs/schema.sql)
- [Phases and what each one built](docs/phases/README.md)

**Status:** Phase 0 (setup) is done. There is no shop yet.

## Run it

Needs Node 24 (`nvm use`), Yarn 1 and Docker.

```bash
docker compose up -d
```

```bash
yarn --cwd apps/api install && yarn --cwd apps/api dev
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

## Check it

In `apps/api` or `apps/web`:

```bash
yarn lint && yarn typecheck && yarn test && yarn build
```
