# Phase 2: accounts and cart

**Status:** done, 2026-12-04.

## Goal
A shopper can fill a cart without an account, register or log in, keep the cart, and log out.

## What was built

| Part | Files | What it does |
|---|---|---|
| Accounts | `route.auth` → controller → `service.auth`, `service.token`, `repo.user`, `repo.session` | Register, login, refresh, logout, me |
| Sessions table | migration `…_auth_session` | Hashes of refresh tokens |
| Cart | `route.cart` → controller → `service.cart` → `repo.cart` (DynamoDB) | Add, change, remove, merge at login |
| Protection | `middleware.auth`, `middleware.origin`, `util.cookie` | Who is asking, and from which site |
| Browser state | `apps/web/src/store/` | Redux store, RTK Query, refresh-and-retry, one small slice |
| Screens | `/cart`, `/login`, `/register`, `/account`, header, "Add to cart" | |

| Endpoint | Does |
|---|---|
| `POST /v1/auth/register`, `/login` | Sets the cookies, merges the guest cart |
| `POST /v1/auth/refresh` | New pair of tokens |
| `POST /v1/auth/logout` | Revokes the login, clears cookies |
| `GET /v1/auth/me` | The logged-in user |
| `GET /v1/cart` | Lines with current name, price and availability |
| `POST /v1/cart/items` | `{ sku, quantity }` |
| `PATCH`, `DELETE /v1/cart/items/:sku` | Change or remove a line |

## Login

- **Access token:** a signed JWT, 15 minutes. Checked without a database read.
- **Refresh token:** random, 30 days, stored only as a SHA-256 hash, **works once**. Using it again means a copy
  exists, so the whole login is revoked.
- Both are **httpOnly** cookies: page scripts cannot read them. `SameSite=Lax` plus an `Origin` check stop other
  sites from making changes (CSRF).
- Passwords are stored with bcrypt. A wrong password and an unknown email give the same answer.

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  B->>A: GET /cart (access token expired)
  A-->>B: 401 TOKEN_EXPIRED
  B->>A: POST /auth/refresh (once, however many requests wait)
  A-->>B: new cookies
  B->>A: GET /cart again
  A-->>B: 200
```

## Cart in DynamoDB

```
pk = CART#u:<userId>  or  CART#g:<guestId>
{ items: [{ sku, quantity }], version, ttl }
```

- **Why DynamoDB:** one cart is always read and written by its key, there is a lot of traffic, no joins are needed,
  and old carts delete themselves (TTL). Orders and stock stay in PostgreSQL, where transactions are needed.
- **No price in the cart.** It is read from PostgreSQL each time, so a price change shows at once, and a price sent
  by the browser is refused. Stock and price are checked again at checkout (Phase 3).
- **Two tabs at once:** each write says "only if the version is still the one I read". If not, read again and retry.
- **TTL** deletes are not immediate, so the code also treats an expired cart as empty.
- **Merge at login:** the guest cart is taken (deleted and returned) once, then added to the account's cart, at most
  10 of an item and 30 lines.

## Redux Toolkit and RTK Query

- **Server data** (user, cart) is in RTK Query's cache. Login and logout invalidate the tags `Me` and `Cart`; cart
  changes put the returned cart straight into the cache.
- **Browser-only state** (the "added to your cart" notice) is in a slice.
- **One store per visit,** made in a client `Providers` component. Server pages passed through it stay Server
  Components, so catalog pages are still cached for everybody.

## Run it

```bash
docker compose up -d
```

```bash
cd apps/api && yarn install && yarn db:deploy && yarn cart:setup && yarn dev
```

```bash
cd apps/web && yarn install && yarn dev
```

DynamoDB Local keeps data **in memory**: after its container restarts, run `yarn cart:setup` again.

## Check it
`yarn lint && yarn typecheck && yarn test && yarn build` in each app (API tests need Postgres and DynamoDB Local).

By hand: add an item as a guest, register, see it still in the cart, change the quantity, log out, log in again.

## Not done yet
- Limit on login attempts (Phase 7, with Redis). Needed before any public deployment.
- Coupons, checkout, password reset, email verification.
- If the merge fails at login, the login still works and a warning is logged; a failure after the guest cart was
  taken loses those items.
- The table on AWS is created by CDK in Phase 10; `cart:setup` is for local use.
- The CI change (DynamoDB service) has not run on GitHub yet.

## Interview questions
1. Why keep the cart in DynamoDB but orders in PostgreSQL?
2. Two tabs add an item at the same moment. What stops one from being lost?
3. Why does the cart store no price?
4. Why must a refresh token work only once, and what happens if two requests refresh together?
5. What does RTK Query give you that a slice with thunks does not?
6. Why is the Redux store created per request or visit and not as a module variable?
