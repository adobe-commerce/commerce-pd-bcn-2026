# Extension Architecture: In-Stock Notifications Middleware

## Document Control

| Field                   | Value                |
| ----------------------- | -------------------- |
| **Version**             | 1.0                  |
| **Status**              | approved             |
| **Last Updated**        | 2026-03-20           |
| **Architect**           | Claude Code          |
| **Requirements Source** | REQUIREMENTS.md v1.0 |

---

## Environment

| Aspect                     | Value                                                               |
| -------------------------- | ------------------------------------------------------------------- |
| **Platform**               | saas                                                                |
| **Application Type**       | headless                                                            |
| **Runtime**                | Node.js 22                                                          |
| **Commerce REST Base URL** | `https://na1-sandbox.api.commerce.adobe.com/4Twvosz7UmPZCNQWV5YdqV` |

---

## Integration Points

### Commerce Events (Commerce → App Builder)

#### Event: `cataloginventory_stock_item_save_commit_after`

- **Trigger**: Admin manually updates a product's stock quantity (all product types)
- **Event Type**: `observer`
- **Full event type**: `com.adobe.commerce.{EVENT_PREFIX}.observer.cataloginventory_stock_item_save_commit_after`
- **Subscription status**: Already subscribed in `commerce-event-subscribe.json` with wildcard `*` — no changes required
- **Payload Fields** (from `EVENTS_SCHEMA.json` and `events.json`):

  | Field                   | Type              | Purpose                                                       |
  | ----------------------- | ----------------- | ------------------------------------------------------------- |
  | `value.product_id`      | string            | Product entity ID — must be resolved to SKU via Commerce REST |
  | `value.qty`             | string            | New quantity (string-encoded number, e.g. `"10"`)             |
  | `value.is_in_stock`     | string            | `"1"` = in stock, `"0"` = out of stock                        |
  | `_origData.is_in_stock` | string\|undefined | Previous in-stock status (used for transition detection)      |
  | `_origData.qty`         | string\|undefined | Previous quantity (supplementary transition check)            |

- **Critical note**: The event payload does **NOT** include SKU — only `product_id`. The `back-in-stock` handler must resolve `product_id` → SKU via a Commerce REST API call.

- **Action Path**: `actions/stock-notifications/back-in-stock/` (6-file handler)
- **Routing**: The existing `stock-commerce` consumer is modified to fan-out to this new handler in addition to its existing `stock-commerce/updated` invocation.

### External System: Stock Notifications API

| Aspect             | Value                                                               |
| ------------------ | ------------------------------------------------------------------- |
| **Type**           | Notification / subscription service                                 |
| **Base URL**       | `https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev`     |
| **API Type**       | REST (JSON)                                                         |
| **Authentication** | Bearer token (`$STOCK_NOTIFICATIONS_API_KEY`)                       |
| **Data Flow**      | Bidirectional (proxy reads + proxy writes + event-triggered writes) |

**Endpoints used:**

| Method | Path                                         | Used By                                   |
| ------ | -------------------------------------------- | ----------------------------------------- |
| `GET`  | `/api/stock-notifications/:sku?email=:email` | `check-status` web action                 |
| `POST` | `/api/stock-notifications/:sku`              | `subscribe` and `unsubscribe` web actions |
| `POST` | `/api/stock-notifications/:sku/notify`       | `back-in-stock` handler and `scheduler`   |

### External System: Adobe Commerce SaaS REST API

| Aspect             | Value                                                                  |
| ------------------ | ---------------------------------------------------------------------- |
| **Type**           | Source of inventory truth                                              |
| **Base URL**       | `https://na1-sandbox.api.commerce.adobe.com/4Twvosz7UmPZCNQWV5YdqV`    |
| **API Type**       | REST                                                                   |
| **Authentication** | IMS OAuth 2.0 Server-to-Server (Bearer token via `@adobe/aio-lib-ims`) |
| **Data Flow**      | App Builder → Commerce (read-only: SKU resolution + stock check)       |

**Endpoints used:**

| Method | Path                                                                                                                                                                                                | Used By                | Purpose                             |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ----------------------------------- |
| `GET`  | `/rest/V1/products?searchCriteria[filter_groups][0][filters][0][field]=id&searchCriteria[filter_groups][0][filters][0][value]={id}&searchCriteria[filter_groups][0][filters][0][condition_type]=eq` | `back-in-stock` pre.js | Resolve `product_id` → SKU          |
| `GET`  | `/rest/V1/stockItems/{sku}`                                                                                                                                                                         | `scheduler`            | Check current stock level for a SKU |

---

## Component Architecture

### Runtime Actions Overview

```
actions/
└── stock-notifications/
    ├── actions.config.yaml           # Package action definitions
    ├── check-status/
    │   └── index.js                  # Public web action: GET subscription status proxy
    ├── subscribe/
    │   └── index.js                  # Public web action: POST subscribe proxy (+ State SKU tracking)
    ├── unsubscribe/
    │   └── index.js                  # Public web action: POST unsubscribe proxy
    ├── back-in-stock/
    │   ├── index.js                  # Orchestrator: validate → transform → pre → send → post
    │   ├── validator.js              # Validate: product_id and qty present in payload
    │   ├── transformer.js            # Extract qty, is_in_stock, _origData from event payload
    │   ├── pre.js                    # Pre: detect back-in-stock transition; check dedup State; resolve SKU
    │   ├── sender.js                 # Send: POST /notify to external API
    │   └── post.js                   # Post: write notified:{sku} to State (24h TTL)
    └── scheduler/
        └── index.js                  # Scheduled fallback: every 15 min stock check + notify
```

### Action: `check-status` (Public Web Action)

- **Path**: `actions/stock-notifications/check-status/index.js`
- **Web**: `yes` | **Auth**: none (`require-adobe-auth: false`)
- **CORS**: `Access-Control-Allow-Origin: *` in response headers
- **Method**: GET (storefront passes `sku` and `email` as query params via `__ow_query`)
- **Purpose**: Proxy to `GET /api/stock-notifications/:sku?email=:email` using stored Bearer token
- **Pattern**: Validate inputs → build upstream request → forward with Bearer auth → return result

### Action: `subscribe` (Public Web Action)

- **Path**: `actions/stock-notifications/subscribe/index.js`
- **Web**: `yes` | **Auth**: none (`require-adobe-auth: false`)
- **CORS**: `Access-Control-Allow-Origin: *` in response headers
- **Method**: POST (body: `{ sku, email }`)
- **Purpose**: Proxy subscribe call + add SKU to `tracked-skus` State on success
- **Pattern**: Validate → call external API with `{ email, subscribed: true }` → on success, upsert SKU into `tracked-skus` State → return result

### Action: `unsubscribe` (Public Web Action)

- **Path**: `actions/stock-notifications/unsubscribe/index.js`
- **Web**: `yes` | **Auth**: none (`require-adobe-auth: false`)
- **CORS**: `Access-Control-Allow-Origin: *` in response headers
- **Method**: POST (body: `{ sku, email }`)
- **Purpose**: Proxy unsubscribe call — does NOT modify `tracked-skus` State
- **Pattern**: Validate → call external API with `{ email, subscribed: false }` → return result

### Action: `back-in-stock` (Event Handler — 6-file pattern)

- **Path**: `actions/stock-notifications/back-in-stock/`
- **Web**: `no` | **Auth**: `require-adobe-auth: true`
- **Trigger**: Invoked by modified `stock-commerce/consumer` via OpenWhisk fan-out
- **Receives**: Full `params.data` object (includes both `value` and `_origData`)

**Execution flow:**

```
index.js
  │
  ├── validator.js      → Ensure value.product_id and value.qty are present
  │
  ├── transformer.js    → Extract: { product_id, qty, is_in_stock, origIsInStock }
  │                        qty = parseFloat(value.qty)
  │                        is_in_stock = value.is_in_stock === '1'
  │                        origIsInStock = _origData?.is_in_stock === '1'
  │
  ├── pre.js            → 1. Check transition: if origIsInStock === true, skip (was already in stock)
  │                        2. If qty <= 0, skip (not in stock yet)
  │                        3. Check State key notified:{sku_placeholder} — but SKU not yet known
  │                        4. Resolve product_id → SKU via Commerce REST API (IMS auth)
  │                        5. Check State key notified:{sku} — if present, skip (dedup)
  │                        6. Returns: { sku } for sender; throws/signals skip if conditions not met
  │
  ├── sender.js         → POST /api/stock-notifications/{sku}/notify (Bearer auth)
  │                        Returns: { success, result } from external API
  │
  └── post.js           → On success: write notified:{sku} = "1" to State with TTL 86400s
                          On failure: log warning, do not throw (best-effort State write)
```

**Note on pre.js SKU resolution**: Since `pre.js` needs the SKU (resolved from `product_id`) to perform dedup check, and the transformer returns the data without SKU, the pre.js receives both `params` (which contains `COMMERCE_BASE_URL`, IMS credentials) and `transformedData`. Pre.js is where the async REST call happens. It returns the resolved SKU as part of its result so `sender.js` and `post.js` can use it.

### Action: `scheduler` (Scheduled Action)

- **Path**: `actions/stock-notifications/scheduler/index.js`
- **Web**: `no` | **Auth**: `require-adobe-auth: true`
- **Trigger**: Alarm trigger, cron `*/15 * * * *`
- **Timeout**: 60 000 ms | **Memory**: 256 MB

**Execution flow:**

```
1. Init State client
2. Read tracked-skus from State → parse as string[] (default to [])
3. If empty → exit immediately
4. For each sku in tracked-skus:
   a. Check notified:{sku} in State → if present, skip
   b. GET /rest/V1/stockItems/{sku} with IMS auth
   c. If response.qty > 0 (in stock):
      → POST /api/stock-notifications/{sku}/notify (Bearer auth)
      → On success: write notified:{sku} = "1" to State (TTL 86400s)
      → On failure: log error, continue to next SKU
   d. If response.qty <= 0 (out of stock): skip
5. Complete
```

---

## Consumer Fan-Out Modification

The existing `actions/stock/commerce/consumer/index.js` is modified to fan-out the `cataloginventory_stock_item_save_commit_after` event to both the existing `stock-commerce/updated` handler and the new `stock-notifications/back-in-stock` handler.

**Modified switch case:**

```javascript
case `com.adobe.commerce.${params.EVENT_PREFIX}.observer.cataloginventory_stock_item_save_commit_after`: {
  // Existing: sync stock to backoffice
  const syncRes = await openwhiskClient.invokeAction(
    'stock-commerce/updated',
    params.data.value
  )
  response = syncRes?.response?.result?.body
  statusCode = syncRes?.response?.result?.statusCode

  // New: trigger back-in-stock notifications (fire-and-forget fan-out)
  // Pass full params.data so back-in-stock handler has access to both value and _origData
  openwhiskClient.invokeAction(
    'stock-notifications/back-in-stock',
    params.data
  ).catch(err => logger.error(`back-in-stock fan-out error: ${err.message}`))

  break
}
```

The notification fan-out is fire-and-forget: it does not block or change the consumer's response. Errors are caught and logged.

---

## Storage Architecture

### App Builder State (`@adobe/aio-lib-state`)

Selected over Files and Database because:

- Both keys are small (< 1 KB), fast-access key-value pairs
- `tracked-skus` benefits from persistence with no expiry
- `notified:{sku}` requires TTL-based auto-expiry — State's built-in TTL is ideal
- No complex queries or relationships needed
- No large binary data involved

| Key Pattern      | Value                     | Storage | TTL               |
| ---------------- | ------------------------- | ------- | ----------------- |
| `tracked-skus`   | JSON string of `string[]` | State   | None (persistent) |
| `notified:{sku}` | `"1"`                     | State   | 86400 s (24 h)    |

**State region**: `amer` (configurable via `STATE_REGION` input parameter)

**Concurrency note**: `tracked-skus` is a read-modify-write pattern. For the subscribe proxy, use read-parse-add-serialize-write. Race conditions between concurrent subscriptions are acceptable (worst case: a SKU is added to the list multiple times — deduplicated on read).

---

## Configuration Impact

### Files to Create

| File                                                       | Details                                       |
| ---------------------------------------------------------- | --------------------------------------------- |
| `actions/stock-notifications/actions.config.yaml`          | Action definitions for all 5 new actions      |
| `actions/stock-notifications/check-status/index.js`        | GET proxy handler                             |
| `actions/stock-notifications/subscribe/index.js`           | POST subscribe proxy                          |
| `actions/stock-notifications/unsubscribe/index.js`         | POST unsubscribe proxy                        |
| `actions/stock-notifications/back-in-stock/index.js`       | Event handler orchestrator                    |
| `actions/stock-notifications/back-in-stock/validator.js`   | Payload validation                            |
| `actions/stock-notifications/back-in-stock/transformer.js` | Data extraction                               |
| `actions/stock-notifications/back-in-stock/pre.js`         | Transition detection + SKU resolution + dedup |
| `actions/stock-notifications/back-in-stock/sender.js`      | External notify call                          |
| `actions/stock-notifications/back-in-stock/post.js`        | State write after notify                      |
| `actions/stock-notifications/scheduler/index.js`           | Scheduled fallback                            |

### Files to Modify

| File                                       | Change                                                                     |
| ------------------------------------------ | -------------------------------------------------------------------------- |
| `app.config.yaml`                          | Add `stock-notifications` package with `$include`, alarm trigger, and rule |
| `actions/stock/commerce/consumer/index.js` | Add fire-and-forget fan-out to `stock-notifications/back-in-stock`         |
| `env.dist`                                 | Add `STOCK_NOTIFICATIONS_API_BASE_URL` and `STOCK_NOTIFICATIONS_API_KEY`   |

### Files NOT Changed

| File                                                                    | Reason                                                                                                                     |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `scripts/commerce-event-subscribe/config/commerce-event-subscribe.json` | Already subscribes to `observer.cataloginventory_stock_item_save_commit_after` with `*` (all fields including `_origData`) |
| `scripts/onboarding/config/events.json`                                 | Stock event already present                                                                                                |
| `scripts/onboarding/config/starter-kit-registrations.json`              | Existing `stock.commerce` registration is reused via fan-out                                                               |

### `app.config.yaml` — Addition

```yaml
stock-notifications:
  license: Apache-2.0
  actions:
    $include: ./actions/stock-notifications/actions.config.yaml
  triggers:
    stock-notifications-cron:
      feed: /whisk.system/alarms/alarm
      inputs:
        cron: "*/15 * * * *"
        maxTriggers: -1
  rules:
    stock-notifications-cron-rule:
      trigger: stock-notifications-cron
      action: stock-notifications/scheduler
```

### `actions/stock-notifications/actions.config.yaml`

```yaml
check-status:
  function: check-status/index.js
  web: "yes"
  runtime: nodejs:22
  inputs:
    LOG_LEVEL: debug
    STOCK_NOTIFICATIONS_API_BASE_URL: $STOCK_NOTIFICATIONS_API_BASE_URL
    STOCK_NOTIFICATIONS_API_KEY: $STOCK_NOTIFICATIONS_API_KEY
  annotations:
    require-adobe-auth: false
    final: true

subscribe:
  function: subscribe/index.js
  web: "yes"
  runtime: nodejs:22
  inputs:
    LOG_LEVEL: debug
    STOCK_NOTIFICATIONS_API_BASE_URL: $STOCK_NOTIFICATIONS_API_BASE_URL
    STOCK_NOTIFICATIONS_API_KEY: $STOCK_NOTIFICATIONS_API_KEY
    STATE_REGION: amer
  annotations:
    require-adobe-auth: false
    final: true

unsubscribe:
  function: unsubscribe/index.js
  web: "yes"
  runtime: nodejs:22
  inputs:
    LOG_LEVEL: debug
    STOCK_NOTIFICATIONS_API_BASE_URL: $STOCK_NOTIFICATIONS_API_BASE_URL
    STOCK_NOTIFICATIONS_API_KEY: $STOCK_NOTIFICATIONS_API_KEY
  annotations:
    require-adobe-auth: false
    final: true

back-in-stock:
  function: back-in-stock/index.js
  web: "no"
  runtime: nodejs:22
  inputs:
    LOG_LEVEL: debug
    STOCK_NOTIFICATIONS_API_BASE_URL: $STOCK_NOTIFICATIONS_API_BASE_URL
    STOCK_NOTIFICATIONS_API_KEY: $STOCK_NOTIFICATIONS_API_KEY
    COMMERCE_BASE_URL: $COMMERCE_BASE_URL
    OAUTH_CLIENT_ID: $OAUTH_CLIENT_ID
    OAUTH_CLIENT_SECRET: $OAUTH_CLIENT_SECRET
    OAUTH_TECHNICAL_ACCOUNT_ID: $OAUTH_TECHNICAL_ACCOUNT_ID
    OAUTH_TECHNICAL_ACCOUNT_EMAIL: $OAUTH_TECHNICAL_ACCOUNT_EMAIL
    OAUTH_ORG_ID: $OAUTH_ORG_ID
    OAUTH_SCOPES: $OAUTH_SCOPES
    STATE_REGION: amer
  annotations:
    require-adobe-auth: true
    final: true

scheduler:
  function: scheduler/index.js
  web: "no"
  runtime: nodejs:22
  inputs:
    LOG_LEVEL: debug
    STOCK_NOTIFICATIONS_API_BASE_URL: $STOCK_NOTIFICATIONS_API_BASE_URL
    STOCK_NOTIFICATIONS_API_KEY: $STOCK_NOTIFICATIONS_API_KEY
    COMMERCE_BASE_URL: $COMMERCE_BASE_URL
    OAUTH_CLIENT_ID: $OAUTH_CLIENT_ID
    OAUTH_CLIENT_SECRET: $OAUTH_CLIENT_SECRET
    OAUTH_TECHNICAL_ACCOUNT_ID: $OAUTH_TECHNICAL_ACCOUNT_ID
    OAUTH_TECHNICAL_ACCOUNT_EMAIL: $OAUTH_TECHNICAL_ACCOUNT_EMAIL
    OAUTH_ORG_ID: $OAUTH_ORG_ID
    OAUTH_SCOPES: $OAUTH_SCOPES
    STATE_REGION: amer
  annotations:
    require-adobe-auth: true
    final: true
  limits:
    timeout: 60000
    memory: 256
```

### Environment Variables (new additions to `env.dist`)

| Variable                           | Purpose                                     | Example                                                         |
| ---------------------------------- | ------------------------------------------- | --------------------------------------------------------------- |
| `STOCK_NOTIFICATIONS_API_BASE_URL` | Base URL of external notifications API      | `https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev` |
| `STOCK_NOTIFICATIONS_API_KEY`      | Bearer token for external notifications API | `pdw-bcn-2026-rr-a8f3e1b9`                                      |

Note: `COMMERCE_BASE_URL`, `OAUTH_*` variables are already present in `env.dist`.

---

## Security Architecture

### Authentication

| Component                  | Method               | Details                                                                |
| -------------------------- | -------------------- | ---------------------------------------------------------------------- |
| Public proxy actions       | None                 | `require-adobe-auth: false` — storefront-facing, no Adobe auth         |
| `back-in-stock` handler    | Adobe IMS (internal) | `require-adobe-auth: true` — invoked by consumer via OpenWhisk         |
| Scheduler                  | Adobe IMS (internal) | `require-adobe-auth: true` — invoked by alarm trigger                  |
| Commerce REST API calls    | IMS OAuth 2.0 S2S    | `@adobe/aio-lib-ims` generates Bearer token from `OAUTH_*` credentials |
| External Notifications API | Static Bearer token  | `STOCK_NOTIFICATIONS_API_KEY` env var, injected via action inputs      |

### Event Validation

The `back-in-stock` handler is invoked internally via OpenWhisk by the consumer (not via direct HTTP). It relies on `require-adobe-auth: true` + `final: true` on the action — the runtime enforces that only authorized callers (same namespace) can invoke it.

The existing `stock-commerce/consumer` already validates the event signature and `type` field before invoking sub-actions. Our handler receives pre-validated data from the consumer.

### Secrets Management

- `STOCK_NOTIFICATIONS_API_KEY` is stored in `.env` locally and CI/CD secrets in production
- Referenced in `actions.config.yaml` as `$STOCK_NOTIFICATIONS_API_KEY` — never hardcoded
- `final: true` annotation on all actions prevents parameter override at invocation time
- `stringParameters()` utility (existing in `actions/utils.js`) already masks values with `token` or `secret` in the key name — `STOCK_NOTIFICATIONS_API_KEY` will be masked automatically in logs

---

## Data Flow

### Storefront → Proxy → External API

```mermaid
graph LR
    A[EDS Storefront] -->|GET/POST no auth| B[check-status / subscribe / unsubscribe\npublic web action]
    B -->|Bearer token\nfrom env| C[External Notifications API]
    C -->|success/error| B
    B -->|CORS *| A
    B -->|subscribe only| D[(App Builder State\ntracked-skus)]
```

### Commerce Event → Back-in-Stock Notification

```mermaid
graph TD
    A[Commerce Admin\nstock update] -->|cataloginventory_stock_item_save_commit_after| B[Adobe I/O Events]
    B --> C[stock-commerce/consumer]
    C -->|existing path| D[stock-commerce/updated]
    C -->|fire & forget fan-out| E[stock-notifications/back-in-stock]
    E --> F{validator.js\nproduct_id present?}
    F -->|no| G[Return error]
    F -->|yes| H{transformer.js\nExtract qty, is_in_stock,\n_origData}
    H --> I{pre.js\nWas already in stock?}
    I -->|yes origIsInStock=true| J[Skip — no transition]
    I -->|no| K{pre.js\nqty > 0?}
    K -->|no| L[Skip — still out of stock]
    K -->|yes| M{pre.js\nnotified:sku in State?}
    M -->|yes| N[Skip — already notified]
    M -->|no| O[pre.js → Commerce REST\nResolve product_id to SKU]
    O --> P[sender.js\nPOST /notify to external API]
    P --> Q[post.js\nWrite notified:sku to State\nTTL 24h]
```

### Scheduled Fallback

```mermaid
graph TD
    A[Alarm Trigger\n*/15 min] --> B[scheduler/index.js]
    B --> C[Read tracked-skus\nfrom State]
    C -->|empty| D[Exit]
    C -->|has SKUs| E[For each SKU]
    E --> F{notified:sku\nin State?}
    F -->|yes| G[Skip SKU]
    F -->|no| H[GET /rest/V1/stockItems/sku\nIMS auth]
    H --> I{qty > 0?}
    I -->|no| J[Skip SKU]
    I -->|yes| K[POST /notify\nexternal API]
    K -->|success| L[Write notified:sku\nState TTL 24h]
    K -->|failure| M[Log error\ncontinue]
```

---

## Architectural Decisions Log

| ID   | Decision                                        | Rationale                                                                                                                                                                         | Alternatives Considered                                                                                             |
| ---- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| AD-1 | Fan-out from existing `stock-commerce/consumer` | Reuses existing I/O Events registration; avoids second registration for same event; fire-and-forget ensures existing sync logic is unaffected                                     | Separate I/O Events registration (more infra complexity); modify `stock-commerce/updated` (mixes concerns)          |
| AD-2 | App Builder State for `tracked-skus` and dedup  | Small payloads, fast key-value access, native TTL for dedup expiry; no complex queries needed                                                                                     | App Builder Database (overkill — no queries/joins needed); external Redis (unnecessary third-party dependency)      |
| AD-3 | SKU resolution via Commerce REST in `pre.js`    | Stock event payload only has `product_id`; REST call must happen before dedup check and before notify                                                                             | Cache product_id→SKU mappings in State (premature optimization; added complexity)                                   |
| AD-4 | `tracked-skus` never shrinks on unsubscribe     | Cannot know if other subscribers remain without a "list subscribers" endpoint on external API; external API gracefully returns 0-sent for zero-subscriber SKUs                    | Remove SKU on unsubscribe (risk of prematurely removing SKU when other subscribers exist)                           |
| AD-5 | 24-hour TTL on `notified:{sku}`                 | Natural dedup window that covers both event-driven and scheduled paths; after 24h, State auto-expires and notification cycle can restart if product goes out of stock and returns | Indefinite TTL with explicit removal on stock-out event (requires subscribing to stock-out events, adds complexity) |
| AD-6 | Public proxy actions with no CORS restrictions  | Storefront requirement; EDS storefronts may vary in domain per environment                                                                                                        | Restrict to specific origin (requires config per environment; not required by product)                              |
| AD-7 | No retry on failure                             | Product requirement; all errors are logged; the 15-minute scheduled fallback provides the resilience backstop                                                                     | Exponential backoff retry (not needed given fallback scheduler)                                                     |
| AD-8 | `commerce-event-subscribe.json` unchanged       | Already subscribes to `observer.cataloginventory_stock_item_save_commit_after` with `*` (all fields); `_origData` is included                                                     | Adding explicit field list (wildcard `*` already provides everything needed)                                        |

---

## Testing Strategy Recommendations

**Unit test focus areas:**

- `back-in-stock/validator.js`: Missing `product_id`, missing `qty`, valid payload
- `back-in-stock/transformer.js`: String-to-float qty conversion, `_origData` undefined handling, `is_in_stock` string coercion
- `back-in-stock/pre.js`: Transition detection logic (was-in-stock skip, qty-zero skip, dedup skip, REST resolution success/failure)
- `back-in-stock/sender.js`: Successful notify response, external API error surfacing
- `back-in-stock/post.js`: State write success, State write failure (warn + continue)
- `check-status/index.js`: Missing params → 400, valid proxy call, upstream error forwarding
- `subscribe/index.js`: Valid subscribe → external call + State write; State write failure → log only (don't fail)
- `unsubscribe/index.js`: Valid unsubscribe → external call; no State modification
- `scheduler/index.js`: Empty State → early exit; in-stock + un-notified → notify called; out-of-stock → skipped; already-notified → skipped; Commerce REST failure → continue

**Mock requirements:**

- `@adobe/aio-lib-state` — mock `init`, `get`, `put`
- `@adobe/aio-lib-ims` or `@adobe/aio-sdk` Core — mock token generation
- `node-fetch` or `axios` — mock HTTP calls to Commerce REST and external notifications API
- `actions/openwhisk.js` — mock `invokeAction` (for consumer fan-out tests)

**Integration test scenarios:**

- Full subscribe → scheduler → notify cycle with live State
- Stock event → consumer → back-in-stock → dedup check → notify

---

## Approvals

| Role           | Name        | Date       |
| -------------- | ----------- | ---------- |
| Architect      | Claude Code | 2026-03-20 |
| Technical Lead |             |            |
