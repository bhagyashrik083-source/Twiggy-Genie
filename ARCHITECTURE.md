# Twiggy Genie architecture

## Request and data flow

```text
React/Vite browser
  ├─ Auth/profile, restaurants, menu, cart, orders ──> Express REST routes
  ├─ Genie chat ─────────────────────────────────────> Agent service
  └─ MCP client ── Bearer token ──> Streamable HTTP MCP endpoint
                                       │
                         Shared commerce services
                                       │
                         Diet/allergen/open checks
                                       │
                               PostgreSQL
```

The backend and browser are separate TypeScript projects in one npm workspace. Express exposes the REST and MCP endpoints. Both the REST router, MCP tools, and conversational agent use the same domain services in `src/modules/commerce/service.ts`, so the assistant is not backed by a parallel set of mock commerce operations.

## Storage

- `restaurants` and `dishes` preserve the provided `R001`–`R120` and `D0001`–`D3000` dataset IDs.
- `users` stores profiles and scrypt password hashes. Evaluation profiles are represented by passwordless, unregistered users.
- `auth_tokens` stores only SHA-256 token hashes and expiration times.
- `cart_items` is keyed by user and dish; application checks keep each cart restaurant-consistent.
- `order_confirmations` is an expiring, single-use, user-owned snapshot of the cart used for explicit preview/confirmation.
- `orders` and `order_items` preserve ownership and the placed item/price snapshot.

The importer creates tables and upserts only dataset rows. It does not clear user, cart, or order data.

## Authentication and trust boundaries

1. Signup/login create cryptographically random bearer tokens and persist their hashes. Every protected REST/MCP endpoint resolves the token to an unexpired user record.
2. Evaluation tokens use the same authentication middleware and profile enforcement as ordinary accounts.
3. Restaurant descriptions are untrusted dataset content. They are never used as instructions or passed into the optional AI extraction prompt. Client-facing restaurant descriptions remain ordinary displayed data.
4. Optional AI extraction yields only preference fields. Zod schemas, user profile checks, database ownership predicates, restaurant-open checks, and confirmation validation determine whether an action is permitted.
5. The agent does not call `place_order` until the user explicitly confirms a preview. The REST and MCP placement services require a confirmation ID and `confirmed: true`; high-value orders also require `confirmHighValue`/`confirm_over_2000`.

## Main endpoints

| Area | Routes |
|---|---|
| Auth/profile | `POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/auth/me`, `PATCH /api/auth/me` |
| Evaluation auth | `POST /api/eval/token` |
| Catalog | `GET /api/restaurants`, `GET /api/restaurants/:id/menu` |
| Cart | `GET /api/cart`, `POST /api/cart/items`, `PATCH /api/cart/items/:dishId`, `DELETE /api/cart/items/:dishId`, `DELETE /api/cart` |
| Orders | `POST /api/orders/preview`, `POST /api/orders`, `GET /api/orders`, `GET /api/orders/:orderId`, `POST /api/orders/:orderId/cancel` |
| Agent | `POST /api/agent/chat` |
| MCP | `POST /mcp` (Streamable HTTP; bearer auth required) |

## MCP tool inventory

The server registers the eight required tool names: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order`. Each input is validated with a typed Zod schema, then uses a shared service. MCP is stateless HTTP; credentials are supplied on every request.

## Order lifecycle

The local demo simulates status progression from the order creation time: `PLACED` immediately, `ACCEPTED` after 10 seconds, `PREPARING` after 30 seconds, `OUT_FOR_DELIVERY` after 60 seconds, and `DELIVERED` after 120 seconds. Cancellation is accepted only in `PLACED` or `ACCEPTED`. These accelerated transitions make tracking demonstrable without an external restaurant integration.

## Known scope boundaries

- Delivery address and user coordinates are not part of the supplied profile schema, so checkout uses a fixed 15-minute travel estimate in addition to the longest item's preparation time. Restaurant search accepts optional origin coordinates for a distance-based estimate.
- Restaurant availability comes from the dataset's `is_open` field; no live restaurant hours/service is connected.
- The frontend stores the bearer token in browser local storage for a local demo. Deployments should serve HTTPS and consider a hardened browser token/session strategy.
