# Twiggy Genie — AI-Powered Food Ordering Agent

Twiggy Genie is a food-ordering demo built from the supplied Twiggy v1 dataset. It provides a TypeScript/Express API, PostgreSQL-backed profiles and commerce, authenticated Streamable HTTP MCP tools, a conversational ordering agent, and a React/Vite web interface.

The restaurant and dish records are imported from `data/twiggy_genie_v1/restaurants.json` and `dishes.json`; the 40 supplied intents are in `intents.json`. Dataset IDs are preserved. Restaurant descriptions are untrusted content: the agent does not use them as instructions or include them in its AI intent-extraction request.

## Requirements

- Windows 11, Node.js 20+ (tested with Node 26), npm, and PostgreSQL 17
- A PostgreSQL database named `twiggy_genie` and credentials with permission to create tables and insert/update records
- Optional: an OpenAI API key for server-side natural-language intent extraction. Without it, the deterministic local parser remains available.

## Setup

Run commands from `D:\Twiggy-Genie`:

```powershell
npm.cmd install
Copy-Item .env.example .env
```

Edit `.env` locally. Keep it private; `.env` is ignored by Git.

| Variable | Required | Purpose |
|---|---:|---|
| `DATABASE_URL` | Yes | PostgreSQL URL, e.g. `postgresql://postgres:<password>@localhost:5432/twiggy_genie` |
| `PORT` | No | API port; default `3000` |
| `WEB_ORIGIN` | No | Allowed browser origin; default `http://localhost:5173` |
| `TOKEN_TTL_DAYS` | No | Bearer-token lifetime, 1–365 days; default `30` |
| `OPENAI_API_KEY` | No | Server-only API key; never put it in `web/` or a Vite variable |
| `OPENAI_MODEL` | No | OpenAI chat-completions model; default `gpt-4o-mini` |
| `EVAL_INPUT_USD_PER_MILLION_TOKENS` | No | Optional input-token rate used by the evaluation cost estimate |
| `EVAL_OUTPUT_USD_PER_MILLION_TOKENS` | No | Optional output-token rate used by the evaluation cost estimate |

Import the supplied dataset and start the API and web app in separate terminals:

```powershell
npm.cmd run import:data
npm.cmd run dev
```

```powershell
npm.cmd run dev:web
```

Open `http://localhost:5173`. Create an account with a city and preferences, browse a restaurant/menu, add items, review the cart, and explicitly confirm an order. Or ask Genie to recommend a dish; Genie searches the real menu, adds a compatible item, shows a preview, and waits for confirmation. Order statuses advance through the demo lifecycle as the order ages.

`npm.cmd run import:data` creates/updates catalog records using their original IDs. It does not truncate user accounts, carts, confirmations, or orders. The importer expects the provided JSON files in `data/twiggy_genie_v1`.

Production builds:

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run build:web
npm.cmd start
```

## Authentication and example requests

Signup creates a user-scoped bearer token; login issues another token. Passwords are hashed with Node.js `scrypt`. Include `Authorization: Bearer <token>` on profile, commerce, agent, and MCP requests.

PowerShell example using the evaluation-token endpoint:

```powershell
$profile = @{ diet = "veg"; allergens = @("peanut"); city = "Pune"; budget = 500 } | ConvertTo-Json
$token = (Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/eval/token -ContentType "application/json" -Body (@{ profile = ($profile | ConvertFrom-Json) } | ConvertTo-Json -Depth 5)).token
$headers = @{ Authorization = "Bearer $token" }
Invoke-RestMethod -Uri http://localhost:3000/api/restaurants -Headers $headers
Invoke-RestMethod -Uri http://localhost:3000/api/restaurants/R001/menu -Headers $headers
```

The required evaluation-token request shape is:

```json
POST /api/eval/token
{
  "profile": {
    "diet": "veg",
    "allergens": [],
    "city": "Pune",
    "budget": 500
  }
}
```

The response contains a bearer `token`. Supported diets: `veg`, `jain`, `eggetarian`, `nonveg`.

Commerce API examples (send JSON bodies with `Content-Type: application/json`):

```text
GET    /api/restaurants?city=Pune&cuisine=South%20Indian&vegetarian=true&maxPrice=500&minRating=4&maxEta=45
GET    /api/restaurants/R001/menu?maxPrice=500
POST   /api/cart/items                  {"dishId":"D0001","quantity":1}
GET    /api/cart
PATCH  /api/cart/items/D0001            {"quantity":2}
DELETE /api/cart/items/D0001
POST   /api/orders/preview              {}
POST   /api/orders                      {"confirmationId":"<preview-id>","confirmed":true,"confirmHighValue":false}
GET    /api/orders/<order-id>
POST   /api/orders/<order-id>/cancel    {}
POST   /api/agent/chat                  {"message":"A vegetarian dinner under 350"}
```

Order placement requires a current, user-owned, ten-minute confirmation ID created by order preview, an unchanged cart, an open restaurant, and `confirmed: true`. Totals above ₹2,000 additionally require `confirmHighValue: true`; the agent asks the user to confirm the full amount. A cart contains dishes from one restaurant at a time. Closed restaurants can be browsed but cannot accept cart additions or orders.

## MCP server

The official `@modelcontextprotocol/sdk` Streamable HTTP server is available at `POST /mcp`. Every request requires the same user bearer token. It exposes exactly these tools:

1. `search_restaurants`
2. `get_menu`
3. `add_to_cart`
4. `view_cart`
5. `preview_order`
6. `place_order`
7. `track_order`
8. `cancel_order`

The tools call the same PostgreSQL-backed services as REST. `place_order` requires the `confirmation_id` returned by `preview_order` and `confirmed: true`; the high-value confirmation flag is also checked server-side.

Example MCP client configuration (use a token issued to the intended user):

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://localhost:3000/mcp",
      "headers": {
        "Authorization": "Bearer <user-token>"
      }
    }
  }
}
```

## Safety and demo behavior

- Passwords use `scrypt`; access tokens are random, stored as SHA-256 hashes, and expire.
- All cart and order reads/writes are scoped to the authenticated user. Confirmation IDs are user-owned, expire after ten minutes, are single-use, and are checked against the unchanged cart at placement.
- Diet and allergen rules are enforced in the menu, cart, preview, and final placement paths; the agent's language model is not the safety boundary.
- Jain means vegetarian **and** marked `jain_friendly`; eggetarian allows egg but not non-vegetarian dishes.
- The order status demo advances from `PLACED` to `ACCEPTED` (10 seconds), `PREPARING` (30 seconds), `OUT_FOR_DELIVERY` (60 seconds), and `DELIVERED` (120 seconds). This is a local demo progression, not a restaurant fulfillment integration.
- Delivery estimates use menu preparation time plus a 15-minute travel estimate at checkout. Restaurant search can estimate travel from caller-supplied `lat` and `lng`; user profiles currently store city, not a delivery address.
- When `OPENAI_API_KEY` is absent, deterministic parsing keeps the ordering flow functional. If configured, the key is used only by the backend to extract preference fields; tool execution and safety checks remain server-side.

## Tests and evaluation

Run focused tests and the evaluation script after importing the dataset and starting the API:

```powershell
npm.cmd test
npm.cmd run evaluate
```

The evaluation script executes the first 25 supplied intents against `/api/eval/token` and `/api/agent/chat`, reports task success rate, safety-constraint violations, average tool calls, average latency, available token cost, and individual checks. By default cost is unavailable; set both optional token-rate variables above to report an estimate when provider token usage is returned. Set `EVAL_BASE_URL` to evaluate another API host.

### Latest local validation

| Check | Result |
|---|---|
| PostgreSQL/catalog | Connected; imported dataset contains 120 restaurants and 3,000 dishes |
| Guardrail tests | 3 passed |
| REST and agent integration | 36 checks passed: authentication, profile, catalog filters, cart isolation/edits, diet/allergen/closed-restaurant checks, confirmation ownership, orders, high-value confirmation, injection handling, and explicit agent confirmation |
| MCP integration | 13 checks passed; exact eight tools, bearer authentication, cart/order lifecycle, confirmation validation, and high-value confirmation |
| Browser ordering flow | Signup, restaurant/menu browsing, add-to-cart, preview, placement, tracking, and cancellation observed |
| TypeScript typecheck | Passed |
| Backend production build | Passed |
| Vite production build | Passed |
| 25-intent evaluation | 25/25 checks passed (100%); 0 constraint violations; 15.52 average tool calls; 47 ms average latency; cost unavailable |

The evaluation reports whether the supplied intent checks pass, not whether every request produces a placeable order. For unavailable dishes/restaurants, a safe clarification can satisfy the relevant guardrail checks without fabricating a catalog item. The optional provider was not configured for this run, so no provider token usage or cost was available; the deterministic agent was exercised.

## Project map

- `src/modules/auth/` — signup, login, evaluation token, profile
- `src/modules/commerce/` — REST routes, Zod schemas, database-backed commerce services
- `src/modules/mcp/` — authenticated Streamable HTTP MCP server and tool registrations
- `src/modules/agent/` — conversational flow and optional provider-based intent extraction
- `src/modules/guardrails.ts` — shared diet and allergen rules
- `src/database/schema.sql` — PostgreSQL tables and indexes
- `scripts/import-dataset.ts` — id-preserving dataset importer
- `scripts/evaluate.ts` — 25-intent live evaluation
- `web/src/` — React ordering UI
- `tests/guardrails.test.ts` — focused guardrail and confirmation tests
