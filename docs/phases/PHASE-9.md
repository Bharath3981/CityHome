# Phase 9: accessibility, Web Vitals, Playwright, tracing

**Status:** done for local running, 2026-12-04. The CI job for the browser tests has not run on GitHub yet.

## What was built

| Part | Files | What it does |
|---|---|---|
| End-to-end tests | `e2e/` | A real browser: guest order and cancel, register and wishlist, keyboard, no Stripe script |
| Accessibility | `e2e/tests/accessibility.spec.ts` | axe (WCAG A and AA rules) on 8 pages and states: no violations found |
| Web Vitals | `components/web-vitals.tsx`, `POST /v1/vitals` | LCP, CLS, INP, FCP, TTFB of real visits, logged by page type |
| Tracing | `apps/api/src/tracing.ts` | OpenTelemetry spans for HTTP, Express, Redis and Prisma; `trace_id` in log lines |

**Found and fixed:** Stripe's script was loaded on the account and admin pages, because importing
`@stripe/stripe-js` adds it. Now `@stripe/stripe-js/pure` loads it only when somebody pays.

## Run it
`docker compose up -d`, then:

```bash
cd e2e
```

```bash
yarn install
```

```bash
yarn test
```

The tests start their own API (5201) and web server (3201) on the **test** database, so your shop is not touched.
Locally they use the installed Google Chrome. Do not run them together with the API's Jest tests: same database.

Traces printed in the terminal (stop `yarn dev` first):

```bash
cd apps/api && yarn dev:trace
```

For Jaeger or a collector use `OTEL_TRACES=otlp` and `OTEL_EXPORTER_OTLP_ENDPOINT`.

## Ideas to explain
- **Test pyramid:** many unit tests, fewer API tests, few browser tests for the journeys that earn money.
- **Find elements as a person does** (role, label): the test breaks when accessibility breaks.
- **Automated checks find only part** of accessibility problems.
- **LCP** (when the main content shows, good ≤ 2.5 s), **INP** (how fast it reacts, ≤ 200 ms), **CLS** (how much it
  jumps, ≤ 0.1). Judged at the 75th percentile of real visits; lab numbers are not field numbers.
- **Trace, span, trace id:** one request, its steps, and the number that joins them with the logs.

## What is not done
- No screen reader test by a person; admin, order and filled account pages are not in the axe run.
- Payment is not in the browser test (it would need Stripe's test mode from the test run).
- Web Vitals are only logged: no dashboard, percentiles or alarm (Phase 10).
- Traces do not cover the worker, DynamoDB or SQS, and the browser sends no trace header.

## Interview questions
1. What belongs in an end-to-end test, and what does not?
2. How do you stop browser tests from being flaky?
3. What are LCP, INP and CLS, and how would you improve a bad LCP?
4. Why measure real visitors if Lighthouse gives a score?
5. What is the difference between logs, metrics and traces?
