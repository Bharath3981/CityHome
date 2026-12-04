# Phase 0: project setup

**Status:** done, 2026-12-04.

## Goal
A project that runs, is tested and has a quality gate, before any shop feature exists.

## What was built

| Part | Files | What it does |
|---|---|---|
| API | `apps/api` | Express 5 + TypeScript. `GET /v1/health`, request ids, JSON logs with secrets hidden, one error shape, security headers, settings checked at start-up, clean shutdown |
| Web | `apps/web` | Next.js 16 App Router + Tailwind. Layout with a skip link; a home page that asks the API if it is up. `/api/*` is forwarded to the API |
| Local services | `docker-compose.yml` | Postgres (5434) and Redis (6380). DynamoDB Local and Elasticsearch are behind profiles for Phases 2 and 6 |
| CI | `.github/workflows/ci.yml` | Install, lint, typecheck, test and build for both apps, on pull requests and pushes to `main` |
| Design | `docs/ARCHITECTURE.md`, `docs/schema.sql` | The plan and the database (not applied yet: Phase 1 does that) |

## How it works

```mermaid
flowchart LR
  B["Browser :3200"] -->|"/api/*"| W["Next.js"]
  W -->|"forwards"| A["API :5200"]
  W -->|"server render calls /v1/health"| A
```

## Why these choices
- **`app.ts` apart from `server.ts`:** tests use the app without opening a port; Lambda can wrap it later.
- **One origin through the Next.js rewrite:** no CORS, and login cookies stay first-party.
- **Settings validated with Zod:** a wrong value stops the server with the setting's name, never its value.
- **Errors in one shape with a request id:** the client can rely on it, and the log can be searched by it.
- **Separate lock files per app:** each deploys on its own.

## Run it
From the repository root (Node 24, Yarn 1, Docker):

```bash
docker compose up -d
```

```bash
yarn --cwd apps/api install && yarn --cwd apps/api dev
```

```bash
yarn --cwd apps/web install && yarn --cwd apps/web dev
```

Open <http://localhost:3200>. The page should show "API connected".

## Check it
In `apps/api` and `apps/web`:

```bash
yarn lint && yarn typecheck && yarn test && yarn build
```

## Not done in this phase
- No database tables, products or pages yet.
- CI has not run on GitHub until the code is pushed.
- `apps/workers`, `infra` and `e2e` are created in their own phases.

## Interview questions
1. Why is `API_URL` not named `NEXT_PUBLIC_API_URL`?
2. Why does the home page call `connection()`?
3. Why does a 500 response hide the error message while the log keeps it?
4. What does `yarn install --frozen-lockfile` protect against?
5. Why finish the requests in flight when `SIGTERM` arrives?
