# Extension Requirements: In-Stock Notifications Middleware

## Document Control

| Field               | Value                 |
| ------------------- | --------------------- |
| **Version**         | 1.0                   |
| **Status**          | approved              |
| **Last Updated**    | 2026-03-20            |
| **Product Manager** | Claude Code           |
| **Stakeholders**    | Partner Days BCN 2026 |

---

## Executive Summary

### Business Objective

Build an Adobe Developer App Builder extension that acts as a secure middleware layer for back-in-stock notifications on an Edge Delivery Services (EDS) storefront. The extension proxies subscription management requests from the storefront to an external notification service, automatically triggers notification emails when Commerce inventory events signal a product has been restocked, and runs a scheduled fallback job every 15 minutes to catch any missed restock events by polling Commerce inventory via REST API.

### Priority

**Level**: high
**Justification**: Directly impacts shopper retention and conversion by re-engaging customers who showed purchase intent on out-of-stock products.

### Success Criteria

1. Storefront can check subscription status, subscribe, and unsubscribe without holding or transmitting the external API key.
2. When a product's inventory transitions from zero to any positive quantity via an Admin stock update, all subscribers receive a back-in-stock email within the event propagation latency window.
3. The scheduled fallback correctly detects restocked products and notifies subscribers for SKUs not yet covered by the event-driven path, at most once per restock cycle per SKU.
4. No duplicate notifications are sent to subscribers for the same restock event.

### KPIs

- Subscription proxy action response time < 2 seconds (p95)
- Scheduled action runtime < 60 seconds for up to 100 tracked SKUs
- Zero leaked API keys to the storefront or browser

---

## Technical Context

| Aspect                     | Value                                                                                          |
| -------------------------- | ---------------------------------------------------------------------------------------------- |
| **Platform**               | saas                                                                                           |
| **Commerce Offering**      | Adobe Commerce as a Cloud Service                                                              |
| **Commerce REST Base URL** | `https://na1-sandbox.api.commerce.adobe.com/4Twvosz7UmPZCNQWV5YdqV`                            |
| **Authentication**         | IMS OAuth 2.0 (Server-to-Server) for Commerce API; Bearer token for external notifications API |
| **App Builder Project**    | Existing project/workspace — no bootstrapping required                                         |

### Constraints

- SaaS platform: no in-process PHP modifications permitted; all logic must be out-of-process via App Builder.
- `merchant_id` must NOT be used in event provider API calls (causes 400 on SaaS).
- The external notifications API key (`pdw-bcn-2026-rr-a8f3e1b9`) must never be exposed to the storefront or logged.
- The storefront-facing web actions must be public (unauthenticated) — the storefront does not authenticate.
- CORS: all origins (`*`) are permitted on public web actions.
- No rate limiting on public web actions.
- All product types (simple, configurable, bundle, virtual) must be monitored.
- No retry logic for failed notify calls — log the error and continue.
- Storefront knows the product SKU and provides it directly.
- Shopper email is provided directly by the storefront (unauthenticated input).

---

## Integration Requirements

### External System: Stock Notifications API

| Aspect             | Value                                                            |
| ------------------ | ---------------------------------------------------------------- |
| **Type**           | Notification / subscription service                              |
| **Base URL**       | `https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev`  |
| **API Type**       | REST (JSON)                                                      |
| **Authentication** | Bearer token (static API key)                                    |
| **API Key**        | `pdw-bcn-2026-rr-a8f3e1b9` (stored as env secret, never in code) |

#### Endpoints

| Method | Path                                         | Purpose                                                             |
| ------ | -------------------------------------------- | ------------------------------------------------------------------- |
| `GET`  | `/api/stock-notifications/:sku?email=:email` | Check if an email is subscribed to a SKU                            |
| `POST` | `/api/stock-notifications/:sku`              | Subscribe (`subscribed: true`) or unsubscribe (`subscribed: false`) |
| `POST` | `/api/stock-notifications/:sku/notify`       | Trigger back-in-stock emails to all subscribers for a SKU           |

#### Response Contract

- All responses return HTTP 200 on success with `{ "success": true, "result": { ... } }`.
- Errors return HTTP 400/401/403 with `{ "success": false, "error": "..." }`.
- Subscribe/unsubscribe are idempotent.
- Unknown SKU returns `subscribed: false` (not 404).
- Email addresses are normalized to lowercase by the external API.

**Data Flow (App Builder → External API):**

- Subscription proxy actions forward storefront requests to this API.
- The inventory event action and scheduled action call the `/notify` endpoint when a restock is detected.

### External System: Adobe Commerce SaaS REST API

| Aspect             | Value                                                               |
| ------------------ | ------------------------------------------------------------------- |
| **Type**           | Source of inventory truth                                           |
| **Base URL**       | `https://na1-sandbox.api.commerce.adobe.com/4Twvosz7UmPZCNQWV5YdqV` |
| **API Type**       | REST                                                                |
| **Authentication** | IMS OAuth 2.0 Bearer token (via `@adobe/aio-lib-ims`)               |

**Used by:** Scheduled fallback action to check current stock levels per SKU.
**Used by:** Stock event action to resolve `product_id` → `sku` (the Commerce stock event payload contains `product_id` but not `sku`; a REST call is required to look up the SKU).

---

## Functional Requirements

### FR-1: Proxy — Check Subscription Status

**Description**: Expose a public, unauthenticated web action that the EDS storefront can call to check whether a given email address is subscribed to back-in-stock notifications for a given SKU.

**User Story**: As a storefront, I want to check subscription status for a shopper without holding the external API key, so that the API secret remains server-side only.

**Trigger**: HTTP GET request from the storefront.

**Request Interface**:

- Method: `GET`
- Query parameters: `sku` (string, required), `email` (string, required)
- Authentication: none (public web action)
- CORS: allow all origins

**Acceptance Criteria**:

- [ ] **Given** a valid SKU and email, **when** the action is called, **then** it forwards the request to `GET /api/stock-notifications/:sku?email=:email` using the stored Bearer token and returns the `result` object to the storefront.
- [ ] **Given** a missing `sku` or `email` parameter, **when** the action is called, **then** it returns HTTP 400 with a descriptive error message.
- [ ] **Given** the external API returns an error, **when** the action receives it, **then** it surfaces the error response to the caller (does not swallow it).
- [ ] **Given** any origin header, **when** the action is called, **then** CORS headers permit the request.

**Error Handling**:

| Scenario                     | Expected Behavior                          |
| ---------------------------- | ------------------------------------------ |
| Missing `sku` or `email`     | Return 400 with validation error           |
| External API returns 401/403 | Return the upstream status/error to caller |
| External API unreachable     | Return 503 with error message, log error   |

---

### FR-2: Proxy — Subscribe to Notifications

**Description**: Expose a public, unauthenticated web action for the EDS storefront to subscribe a shopper email to back-in-stock notifications for a SKU.

**User Story**: As a shopper, I want to subscribe to back-in-stock notifications for an out-of-stock product, so I am emailed when it becomes available again.

**Trigger**: HTTP POST request from the storefront.

**Request Interface**:

- Method: `POST`
- Body: `{ "sku": string, "email": string }`
- Authentication: none (public web action)
- CORS: allow all origins

**Side Effect — SKU Tracking**: Upon a successful subscription response from the external API, the action MUST add the SKU to the tracked SKU set in App Builder State (key: `tracked-skus`) so the scheduled fallback knows which SKUs to check.

**Acceptance Criteria**:

- [ ] **Given** a valid SKU and email, **when** the action is called, **then** it calls `POST /api/stock-notifications/:sku` with `{ email, subscribed: true }` using the stored Bearer token and returns the result to the storefront.
- [ ] **Given** a successful external API response, **when** subscribe completes, **then** the SKU is added to the `tracked-skus` set in App Builder State.
- [ ] **Given** a missing `sku` or `email`, **when** the action is called, **then** it returns HTTP 400 with a descriptive error.
- [ ] **Given** the external API returns an error, **when** the action receives it, **then** it surfaces the error to the caller.

**Error Handling**:

| Scenario                      | Expected Behavior                                                                   |
| ----------------------------- | ----------------------------------------------------------------------------------- |
| Missing `sku` or `email`      | Return 400 with validation error                                                    |
| External API returns error    | Surface the upstream error to caller                                                |
| App Builder State write fails | Log the error; still return the API response to caller (State write is best-effort) |

---

### FR-3: Proxy — Unsubscribe from Notifications

**Description**: Expose a public, unauthenticated web action for the EDS storefront to unsubscribe a shopper email from back-in-stock notifications for a SKU.

**User Story**: As a shopper, I want to unsubscribe from back-in-stock notifications for a product I no longer want, so I stop receiving emails.

**Trigger**: HTTP POST request from the storefront.

**Request Interface**:

- Method: `POST`
- Body: `{ "sku": string, "email": string }`
- Authentication: none (public web action)
- CORS: allow all origins

**Note**: The SKU is NOT removed from `tracked-skus` on unsubscribe because other shoppers may still be subscribed. The external API handles the subscriber count; the scheduled action will call notify regardless, and the external API gracefully returns zero-sent when there are no subscribers.

**Acceptance Criteria**:

- [ ] **Given** a valid SKU and email, **when** the action is called, **then** it calls `POST /api/stock-notifications/:sku` with `{ email, subscribed: false }` and returns the result to the storefront.
- [ ] **Given** an email that was not subscribed, **when** called, **then** the idempotent external API response is returned without error.
- [ ] **Given** a missing `sku` or `email`, **when** the action is called, **then** it returns HTTP 400 with a descriptive error.

---

### FR-4: Event-Driven Back-in-Stock Detection

**Description**: Listen to the Adobe Commerce `cataloginventory_stock_item_save_commit_after` event. When the event indicates a stock item has transitioned from zero quantity to a positive quantity (back in stock), call the external API's notify endpoint to email all subscribers for that SKU.

**User Story**: As a shopper who subscribed to a notification, I want to receive a back-in-stock email within minutes of the Admin updating inventory, so I can act on the opportunity quickly.

**Trigger**: Adobe I/O Event — `com.adobe.commerce.observer.cataloginventory_stock_item_save_commit_after`

**Key Payload Fields**:

| Field                   | Type   | Notes                                                                            |
| ----------------------- | ------ | -------------------------------------------------------------------------------- |
| `value.product_id`      | string | Product entity ID — must be resolved to SKU via Commerce REST API                |
| `value.qty`             | string | New quantity (string-encoded number)                                             |
| `value.is_in_stock`     | string | "1" = in stock, "0" = out of stock                                               |
| `_origData.qty`         | varies | Previous quantity (if subscribed to `_origData`) — used for transition detection |
| `_origData.is_in_stock` | varies | Previous in-stock status                                                         |

**SKU Resolution**: The stock event payload contains `product_id` but not `sku`. The action must call `GET /rest/V1/products?searchCriteria[filter_groups][0][filters][0][field]=id&searchCriteria[filter_groups][0][filters][0][value]={product_id}` on the Commerce REST API using IMS auth to obtain the product SKU.

**Back-in-Stock Condition**: `parseFloat(value.qty) > 0` is sufficient. If `_origData` is available and `_origData.is_in_stock === "1"` (was already in stock), skip the notification to avoid triggering for simple quantity updates on products that were never out of stock.

**Deduplication**: Before calling notify, check App Builder State key `notified:{sku}`. If it exists (TTL: 24 hours), skip the notification. After a successful notify call, set `notified:{sku}` with a 24-hour TTL.

**Acceptance Criteria**:

- [ ] **Given** a stock event where `qty > 0` and the product was previously out of stock, **when** the action runs, **then** it resolves the SKU via Commerce REST API and calls `POST /api/stock-notifications/:sku/notify`.
- [ ] **Given** a stock event where `qty > 0` but the product was already in stock (no transition), **when** the action runs, **then** it does NOT call the notify endpoint.
- [ ] **Given** `notified:{sku}` exists in State (within 24-hour TTL), **when** the action runs, **then** it skips the notify call (deduplication).
- [ ] **Given** a successful notify call, **when** the action completes, **then** `notified:{sku}` is written to State with a 24-hour TTL.
- [ ] **Given** the notify call fails, **when** the action handles the error, **then** it logs the error via `Core.Logger` and does NOT retry.
- [ ] **Given** the SKU resolution REST call fails, **when** the action handles it, **then** it logs the error and returns without calling notify.
- [ ] **Given** any origin, **when** the action runs, **then** the external API key is never logged or exposed.

**Error Handling**:

| Scenario                          | Expected Behavior                               |
| --------------------------------- | ----------------------------------------------- |
| Commerce REST SKU lookup fails    | Log error, stop processing this event           |
| External notify API returns error | Log error, no retry                             |
| App Builder State write fails     | Log warning; notification still counted as sent |
| App Builder State read fails      | Log warning; proceed with notify (fail-open)    |

---

### FR-5: Scheduled Fallback — Stock Check and Notify

**Description**: Run a scheduled action every 15 minutes that iterates over all tracked SKUs (stored in App Builder State), checks current inventory for each via the Commerce REST API, and calls the external notify endpoint for any SKU that is currently in stock and has not been notified within the last 24 hours.

**User Story**: As a system operator, I want a fallback mechanism to catch any restock events that the event-driven path may have missed, so subscribers always receive notifications even if event delivery is delayed or lost.

**Trigger**: Scheduled — cron expression `*/15 * * * *` (every 15 minutes)

**Algorithm**:

1. Read `tracked-skus` from App Builder State. If empty, exit.
2. For each tracked SKU:
   a. Check `notified:{sku}` in App Builder State. If it exists, skip (already notified recently).
   b. Call Commerce REST API to get current stock level for the SKU.
   c. If `qty > 0` (in stock): call `POST /api/stock-notifications/:sku/notify`.
   d. On success: write `notified:{sku}` to State with a 24-hour TTL.
   e. On failure: log the error, continue to next SKU.

**Commerce REST Endpoint for Stock Check**: `GET /rest/V1/stockItems/{sku}` (SaaS) — returns stock item with `qty` field.

**Acceptance Criteria**:

- [ ] **Given** no tracked SKUs, **when** the scheduled action runs, **then** it exits immediately without making any external calls.
- [ ] **Given** a tracked SKU that is currently in stock and has no `notified:{sku}` State key, **when** the action runs, **then** it calls the notify endpoint and sets the State key.
- [ ] **Given** a tracked SKU that is currently out of stock, **when** the action runs, **then** it does NOT call the notify endpoint.
- [ ] **Given** `notified:{sku}` is present in State (within 24-hour TTL), **when** the action runs, **then** it skips the SKU (deduplication).
- [ ] **Given** the Commerce REST call fails for a SKU, **when** the action handles it, **then** it logs the error and continues to the next SKU.
- [ ] **Given** the notify call fails for a SKU, **when** the action handles it, **then** it logs the error and continues to the next SKU.
- [ ] **Given** the scheduled action runs, **when** it processes SKUs, **then** the external API key is never logged.

**Error Handling**:

| Scenario                      | Expected Behavior                       |
| ----------------------------- | --------------------------------------- |
| Commerce REST call fails      | Log error, skip SKU, continue           |
| External notify API fails     | Log error, skip SKU, continue           |
| App Builder State read fails  | Log warning; fail-open (attempt notify) |
| App Builder State write fails | Log warning; continue                   |

---

## Business Rules

### BR-1: Back-in-Stock Threshold

A product is considered "back in stock" when `parseFloat(qty) > 0`. There is no minimum quantity threshold beyond zero.

### BR-2: Deduplication via App Builder State

A notification for a given SKU must not be sent more than once per 24-hour window. App Builder State key `notified:{sku}` (TTL: 86400 seconds) is the deduplication mechanism shared between the event-driven action (FR-4) and the scheduled fallback (FR-5).

### BR-3: SKU Tracking for Scheduled Fallback

The `tracked-skus` State key holds the set of SKUs that have ever had at least one subscriber. SKUs are added by the subscribe proxy action (FR-2). SKUs are never removed from this set, because the external API handles the case of zero subscribers gracefully (returns `totalSubscribers: 0, sent: 0`). This is intentional to avoid needing to count subscribers on our side.

### BR-4: Stock Transition Detection

For the event-driven action (FR-4), a notification is only triggered when the product transitions from out-of-stock to in-stock. If `_origData.is_in_stock` is available and equals `"1"`, the product was already in stock before the save — no notification should be fired (this avoids notifying on every admin quantity update for products that are always in stock).

### BR-5: API Key Confidentiality

The external notifications API Bearer token must be stored as an environment variable (`STOCK_NOTIFICATIONS_API_KEY`) and injected as an action input parameter via `app.config.yaml`. It must never appear in logs, response bodies, or be forwarded to the storefront.

### BR-6: Storefront-Facing Actions Are Fully Public

The three proxy actions (FR-1, FR-2, FR-3) must have `require-adobe-auth: false` and `web: 'yes'` in their action configurations. The storefront will call them directly from the browser without any Adobe authentication.

---

## Data Requirements

### State Store Keys (App Builder State)

| Key              | Value Type            | TTL                 | Description                                  |
| ---------------- | --------------------- | ------------------- | -------------------------------------------- |
| `tracked-skus`   | JSON array of strings | No TTL (persistent) | SKUs that have ever been subscribed          |
| `notified:{sku}` | string (`"1"`)        | 86400 s (24 h)      | Deduplication flag — set after a notify call |

### Environment Variables (to add to `env.dist` and `.env`)

| Variable                           | Description                                       |
| ---------------------------------- | ------------------------------------------------- |
| `STOCK_NOTIFICATIONS_API_BASE_URL` | Base URL of external notifications API            |
| `STOCK_NOTIFICATIONS_API_KEY`      | Bearer token for external notifications API       |
| `COMMERCE_BASE_URL`                | Commerce SaaS REST base URL (already in env.dist) |

### Commerce REST API Calls

| Purpose                   | Endpoint                                  | Auth       |
| ------------------------- | ----------------------------------------- | ---------- |
| Resolve product_id → SKU  | `GET /rest/V1/products?searchCriteria...` | IMS Bearer |
| Check current stock level | `GET /rest/V1/stockItems/{sku}`           | IMS Bearer |

---

## Non-Functional Requirements

### Performance

- Proxy actions (FR-1, FR-2, FR-3): p95 response time < 2 seconds.
- Scheduled action (FR-5): must complete within the 60-second default action timeout for up to 100 tracked SKUs. Increase timeout limit if needed.
- Event action (FR-4): must complete within 60 seconds including the Commerce REST SKU resolution call.

### Security

- IMS OAuth 2.0 (Server-to-Server) for all Commerce REST API calls.
- External API key stored as action input parameter, sourced from `$STOCK_NOTIFICATIONS_API_KEY` environment variable.
- Public web actions must NOT expose the API key in any response field or log line.
- Shopper email is user-supplied input — no storage in App Builder, passed directly to the external API.

### Reliability

- No retry on failure. All errors are surfaced and logged.
- Scheduled fallback provides resilience against missed inventory events.
- State operations (read/write) are best-effort: a State failure must not block the primary notification flow.

### Observability

- All actions use `Core.Logger` for structured logging.
- Log levels: `debug` for normal flow, `warn` for State failures, `error` for API failures.
- Never log: API keys, full email addresses in production, raw HTTP credentials.

---

## Scheduled Operations

### Scheduled Action: Stock Fallback Check

| Field        | Value                                            |
| ------------ | ------------------------------------------------ |
| **Name**     | `stock-notifications-scheduler`                  |
| **Cron**     | `*/15 * * * *`                                   |
| **Timezone** | UTC                                              |
| **Action**   | `actions/stock-notifications/scheduler/index.js` |
| **Timeout**  | 60 000 ms (increase if SKU list grows)           |
| **Memory**   | 256 MB                                           |

---

## Error Handling Summary

| Component               | Error Scenario                | Behavior                                 |
| ----------------------- | ----------------------------- | ---------------------------------------- |
| All proxy actions       | Missing required parameters   | Return HTTP 400 with descriptive message |
| All proxy actions       | External API unavailable      | Return HTTP 503, log error               |
| All proxy actions       | External API auth error       | Surface 401/403 to caller                |
| Event action (FR-4)     | SKU resolution fails          | Log error, stop processing               |
| Event action (FR-4)     | Notify call fails             | Log error, no retry                      |
| Event action (FR-4)     | State read/write fails        | Log warning, fail-open                   |
| Scheduled action (FR-5) | Commerce REST fails for a SKU | Log error, continue to next SKU          |
| Scheduled action (FR-5) | Notify call fails for a SKU   | Log error, continue to next SKU          |
| Scheduled action (FR-5) | State fails                   | Log warning, fail-open                   |

---

## Testing Requirements

- **Unit test coverage**: >= 80% for all action files (index, validator, pre, transformer, sender, post).
- **Test framework**: Jest (matches existing starter kit setup).
- **Test scenarios to cover**:
  - Proxy actions: valid request → successful proxy; missing params → 400; external API error → surfaced.
  - Event action: stock transition → notify called; no transition → notify not called; deduplication → notify skipped; SKU resolution failure → error logged.
  - Scheduled action: empty SKU list → exits early; in-stock SKU → notify called; out-of-stock SKU → skipped; already notified SKU → skipped.

---

## Acceptance Criteria (Master Checklist)

### Functional

- [ ] FR-1 (Check Status): Proxy correctly forwards status check to external API without exposing API key.
- [ ] FR-2 (Subscribe): Proxy subscribes shopper and adds SKU to tracked-skus State.
- [ ] FR-3 (Unsubscribe): Proxy unsubscribes shopper; does not modify tracked-skus State.
- [ ] FR-4 (Event-Driven): Commerce stock event triggers notify for back-in-stock transitions; deduplication works.
- [ ] FR-5 (Scheduled): Scheduler checks all tracked SKUs, notifies in-stock ones, respects deduplication.
- [ ] All business rules (BR-1 through BR-6) enforced in implementation.

### Technical

- [ ] All storefront-facing actions are public web actions (`require-adobe-auth: false`).
- [ ] CORS headers (`Access-Control-Allow-Origin: *`) present on all proxy action responses.
- [ ] API key sourced from environment variable only; never appears in logs or responses.
- [ ] Commerce REST calls use IMS OAuth 2.0 Bearer token.
- [ ] App Builder State used for `tracked-skus` and `notified:{sku}` deduplication.
- [ ] `notified:{sku}` State keys have 24-hour TTL.
- [ ] Scheduled action registered in `app.config.yaml` with `*/15 * * * *` cron.
- [ ] Stock event subscribed in `commerce-event-subscribe.json` with correct `observer.` prefix.
- [ ] All 6 handler files generated for the event-driven stock action.
- [ ] `env.dist` updated with `STOCK_NOTIFICATIONS_API_BASE_URL` and `STOCK_NOTIFICATIONS_API_KEY`.
- [ ] Unit test coverage >= 80%.
- [ ] Lint checks pass.

### Documentation

- [ ] README updated with new actions, env vars, and architecture overview.
- [ ] `env.dist` comments explain new variables.

---

## Approvals

| Role            | Name        | Date       |
| --------------- | ----------- | ---------- |
| Product Manager | Claude Code | 2026-03-20 |
| Technical Lead  |             |            |
