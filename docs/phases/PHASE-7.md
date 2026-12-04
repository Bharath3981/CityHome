# Phase 7: Redis cache and rate limits

**Status:** done for local running, 2026-12-04. Phase 6 (Elasticsearch) was skipped for now; nothing here needs it.

## Goal
Popular catalog pages do not hit the database every time, and nobody can try thousands of passwords.
The shop keeps working when Redis is down.

## What was built

| Part | Files | What it does |
|---|---|---|
| Connection | `repo.redis` | One client, commands fail fast (200 ms), "not available" instead of errors |
| Cache | `service.cache`, `service.catalog` | Cache-aside for categories (300 s), lists and products (60 s) |
| Rate limits | `service.rate-limit`, `middleware.rate-limit` | Fixed window counters; 429 with `Retry-After` |
| Clearing | `scripts/cache-clear.ts` | `yarn cache:clear` |
| Tests | `redis.test`, `redis-down.test` | Redis database 15, emptied by the tests |

**Never cached:** availability, cart prices, checkout prices, anything about a person.

## Limits

| Request | Counted by | Limit |
|---|---|---|
| Login | address + email | 10 in 15 min |
| Login | email | 50 in 15 min |
| Login | address | 100 in 15 min |
| Register | address | 30 in an hour |
| Refresh | address | 120 a minute |
| Checkout quote | account, else address | 120 a minute |
| Checkout, pay | account, else address | 30 in 10 min each |

## Ideas to explain
- **Cache-aside:** the application reads the cache, and on a miss reads the database and fills it.
- **Invalidation by version:** keys contain a version number; raising it makes all old keys unused. No searching and
  deleting keys; the old ones expire.
- **Stampede:** when a popular key expires, requests that miss together share one database read (per server).
  Random extra seconds stop many keys expiring together.
- **Atomic counting:** a Lua script does INCR and the expiry as one step.
- **Fixed window:** simple, but allows up to twice the limit around the edge of two windows. A sliding window or
  token bucket is smoother.
- **Fail open:** without Redis, requests are not limited. A bank would choose to fail closed.
- **`X-Forwarded-For` can be made up.** `TRUST_PROXY` says how many proxies to believe; 0 by default.

## Run it
`docker compose up -d`, then in `apps/api`: `yarn dev`. See the keys:

```bash
docker exec cityhome-redis-1 redis-cli --scan
```

After changing the catalog by hand or by seeding: `yarn cache:clear` (`yarn db:setup` does it).

## What is not done
- **Locally every browser request reaches the API from the web server's address** (the Next.js rewrite), so the
  "address" limits are shared by everyone. In production the load balancer or API Gateway must add the real address
  and `TRUST_PROXY` must match; check it with a made-up header after deploying.
- Someone can still lock an account's login for 15 minutes with 50 tries from several addresses.
- Cart, delivery estimate and catalog reads have no limit; a CDN and WAF do that (Phase 10).
- After a change, the web app may show old data for up to 60 s more (its own Next.js cache).
- Redis memory limit and eviction policy are set with AWS.

## Interview questions
1. Cache-aside versus write-through: which is this, and why?
2. How do you keep a cache from showing wrong data?
3. What is a cache stampede, and how do you stop it?
4. Why must INCR and EXPIRE be atomic?
5. Redis goes down. What should the shop do?
6. Why can an IP-based rate limit be wrong behind a proxy?
