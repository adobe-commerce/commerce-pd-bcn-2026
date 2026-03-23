# Extension Architecture: Product UGC Middleware

## Document Control

| Field | Value |
|-------|-------|
| **Version** | 1.0 |
| **Status** | approved |
| **Last Updated** | 2026-03-19 |
| **Architect** | Adobe Commerce Solutions Architect |
| **Requirements Source** | REQUIREMENTS.md v1.0 |

---

## Environment

| Aspect | Value |
|--------|-------|
| **Platform** | saas |
| **Application Type** | headless |
| **Commerce Version** | Cloud Service (versionless SaaS) |
| **Runtime** | nodejs:22 |
| **Trigger Model** | Synchronous HTTP (no I/O Events) |

---

## Architectural Approach: Proxy Web Actions

This integration is **not** an event-driven Integration Starter Kit (ISK) back-office sync. It is a **headless App Builder proxy layer** — a set of publicly accessible web actions that the EDS storefront calls directly over HTTP. The ISK 6-file handler pattern (`index / validator / pre / transformer / sender / post`) does **not** apply here.

Each action:
1. Receives an HTTP request from the storefront (method, query params, body)
2. Validates required query parameters
3. Forwards the request to the external UGC API, injecting the Bearer token from an action input
4. Returns the external API's HTTP status code, body, and CORS headers to the storefront

No Commerce I/O Events, event subscriptions, or event providers are involved.

---

## Integration Points

### External System: Product UGC API

| Aspect | Value |
|--------|-------|
| **Purpose** | Persist and retrieve product reviews, ratings, and Q&A |
| **Type** | Custom REST/JSON API |
| **Base URL** | `https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev` |
| **Authentication** | Static Bearer token (S2S, injected server-side) |
| **Auth Header** | `Authorization: Bearer <UGC_API_BEARER_TOKEN>` |
| **Data Flow** | Storefront → App Builder Action → External API |
| **API Contract** | `docs/PRODUCT_RATINGS_AND_REVIEWS.md` |

### Storefront: Edge Delivery Services

| Aspect | Value |
|--------|-------|
| **Type** | Browser-based JavaScript (no IMS context) |
| **Call Pattern** | Direct HTTPS calls to App Builder web action URLs |
| **Auth** | None — actions are publicly accessible |
| **CORS requirement** | Browser enforces CORS; actions must return CORS headers |

---

## Component Architecture

### Runtime Actions — Package: `ugc`

All 12 actions live under the `ugc` package in `app.config.yaml` and share a common `utils.js`.

```
actions/
└── ugc/
    ├── actions.config.yaml          # Package-level action declarations
    ├── utils.js                     # Shared: proxyRequest, corsHeaders, missingParam
    ├── get-product-ugc/index.js     # GET  /api/product-ugc/:sku
    ├── get-reviews/index.js         # GET  /api/reviews/:sku
    ├── create-review/index.js       # POST /api/reviews/:sku
    ├── delete-review/index.js       # DELETE /api/reviews/:sku/:reviewId
    ├── get-ratings/index.js         # GET  /api/ratings/:sku
    ├── create-rating/index.js       # POST /api/ratings/:sku
    ├── delete-rating/index.js       # DELETE /api/ratings/:sku/:ratingId
    ├── get-questions/index.js       # GET  /api/questions/:sku
    ├── create-question/index.js     # POST /api/questions/:sku
    ├── delete-question/index.js     # DELETE /api/questions/:sku/:questionId
    ├── create-answer/index.js       # POST /api/questions/:sku/:questionId/answers
    └── delete-answer/index.js       # DELETE /api/questions/:sku/:questionId/answers/:answerId
```

### Action Inventory

| Action Name | Method | Required Query Params | Body Fields | External API Path |
|-------------|--------|----------------------|-------------|-------------------|
| `get-product-ugc` | GET | `sku` | — | `GET /api/product-ugc/{sku}` |
| `get-reviews` | GET | `sku` | — | `GET /api/reviews/{sku}` |
| `create-review` | POST | `sku` | `rating`, `review`, `user` | `POST /api/reviews/{sku}` |
| `delete-review` | DELETE | `sku`, `reviewId` | — | `DELETE /api/reviews/{sku}/{reviewId}` |
| `get-ratings` | GET | `sku` | — | `GET /api/ratings/{sku}` |
| `create-rating` | POST | `sku` | `rating`, `user` | `POST /api/ratings/{sku}` |
| `delete-rating` | DELETE | `sku`, `ratingId` | — | `DELETE /api/ratings/{sku}/{ratingId}` |
| `get-questions` | GET | `sku` | — | `GET /api/questions/{sku}` |
| `create-question` | POST | `sku` | `content`, `user` | `POST /api/questions/{sku}` |
| `delete-question` | DELETE | `sku`, `questionId` | — | `DELETE /api/questions/{sku}/{questionId}` |
| `create-answer` | POST | `sku`, `questionId` | `content`, `user` | `POST /api/questions/{sku}/{questionId}/answers` |
| `delete-answer` | DELETE | `sku`, `questionId`, `answerId` | — | `DELETE /api/questions/{sku}/{questionId}/answers/{answerId}` |

### Shared `utils.js` Contract

```javascript
// Build CORS headers for every response
function corsHeaders() → object

// Build URL + call external API with Bearer token
// Returns { statusCode, body } mirroring the external API response
async function proxyRequest(url, method, token, body = undefined) → { statusCode, body }

// Return a 400 response object for missing parameters
function missingParam(name) → { statusCode: 400, headers, body }

// Return OPTIONS preflight 200 response
function preflightResponse() → { statusCode: 200, headers, body: '' }
```

### Action Internal Flow (all 12 actions follow this pattern)

```
Incoming HTTP request
        │
        ▼
1. Handle OPTIONS preflight → return 200 + CORS headers (exit)
        │
        ▼
2. Validate required query params (sku, etc.)
   ✗ Missing → return 400 + CORS headers (exit)
        │
        ▼
3. Check UGC_API_BEARER_TOKEN is configured
   ✗ Missing → return 500 + CORS headers (exit)
        │
        ▼
4. Parse body (for POST actions) from __ow_body (base64)
        │
        ▼
5. proxyRequest(externalUrl, method, token, body?)
   ✗ Network error → return 502 + CORS headers (exit)
        │
        ▼
6. Return external API statusCode + body + CORS headers
```

---

## Configuration Architecture

### `app.config.yaml` — New Package

Add the `ugc` package alongside existing packages:

```yaml
ugc:
  license: Apache-2.0
  actions:
    $include: ./actions/ugc/actions.config.yaml
```

### `actions/ugc/actions.config.yaml` — Action Declarations

All 12 actions follow the same declaration pattern:

```yaml
# GET actions (no body)
get-product-ugc:
  function: ./get-product-ugc/index.js
  web: 'yes'
  runtime: nodejs:22
  inputs:
    LOG_LEVEL: debug
    UGC_API_BEARER_TOKEN: $UGC_API_BEARER_TOKEN
    UGC_API_BASE_URL: $UGC_API_BASE_URL
  annotations:
    require-adobe-auth: false
    final: true

# Pattern repeats for all 12 actions...
```

**Critical annotations:**
- `web: 'yes'` — enables HTTP access
- `require-adobe-auth: false` — makes the action publicly accessible (no IMS token needed)
- `final: true` — prevents clients from overriding `UGC_API_BEARER_TOKEN` at invocation time, even though the action is public

### `env.dist` — New Variables

```bash
# UGC Proxy Middleware
# Bearer token for the external Product UGC API (Reviews, Ratings, Q&A)
UGC_API_BEARER_TOKEN=
# Base URL of the external Product UGC API
UGC_API_BASE_URL=
```

### Files Requiring Changes

| File | Change | Details |
|------|--------|---------|
| `app.config.yaml` | Add package | Add `ugc` package with `$include` |
| `actions/ugc/actions.config.yaml` | Create | Declare all 12 actions |
| `actions/ugc/utils.js` | Create | Shared proxy helpers |
| `actions/ugc/*/index.js` (×12) | Create | Individual proxy actions |
| `env.dist` | Update | Add `UGC_API_BEARER_TOKEN` and `UGC_API_BASE_URL` |

**No changes required to:**
- `commerce-event-subscribe.json` (no I/O Events used)
- `events.json`
- `starter-kit-registrations.json`
- `providers.json`
- Any existing ISK action

---

## Security Architecture

### Authentication

| Layer | Mechanism |
|-------|-----------|
| Storefront → App Builder | None (public actions by design) |
| App Builder → External API | Bearer token in `Authorization` header |
| Token storage (local) | `.env` file (gitignored) |
| Token storage (deployed) | App Builder action default parameters (encrypted) |

### Token Protection

The `final: true` annotation on all actions prevents a caller from overriding the `UGC_API_BEARER_TOKEN` input via query parameters or request headers, even though `require-adobe-auth: false`. This means the Bearer token can only be set at deployment time via the action's default parameters.

The token is referenced as `params.UGC_API_BEARER_TOKEN` inside the action. The existing `actions/utils.js` `stringParameters()` function already redacts any parameter containing the word "token" in its name — the UGC token will be automatically masked in logs.

### What Is Intentionally Public

These actions are intentionally unauthenticated because:
- EDS storefronts run in browser contexts with no IMS session
- The external UGC API itself has no per-user authentication model
- The Bearer token is the only credential, and it lives server-side in the action

### CORS Headers

Returned on every response (including `OPTIONS` preflight and error responses):

```javascript
{
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json'
}
```

Wildcard origin is appropriate for read operations. Write operations (POST, DELETE) are protected server-side by the Bearer token, so wildcard origin is acceptable for MVP.

---

## Data Flow

```mermaid
graph LR
    EDS[EDS Storefront<br/>Browser JS]
    AB[App Builder<br/>Web Action]
    EXT[External UGC API<br/>pd-bcn-2026-...]

    EDS -- "GET/POST/DELETE<br/>(no auth)" --> AB
    AB -- "validate params" --> AB
    AB -- "GET/POST/DELETE<br/>+ Bearer token" --> EXT
    EXT -- "200/201/400/404/..." --> AB
    AB -- "same status<br/>+ CORS headers" --> EDS
```

### Request Lifecycle Example: Create Review

```
Browser
  │  POST https://{namespace}.adobeioruntime.net/api/v1/web/ugc/create-review
  │  ?sku=ADB153
  │  Body: { "rating": 5, "review": "Great!", "user": "alice@example.com" }
  │  (no Authorization header)
  ▼
App Builder — create-review/index.js
  │  1. __ow_method === 'options'? No, continue
  │  2. params.sku present? Yes
  │  3. params.UGC_API_BEARER_TOKEN set? Yes
  │  4. Decode __ow_body (base64) → { rating: 5, review: "Great!", user: "alice@example.com" }
  │  5. fetch("https://pd-bcn-2026-.../api/reviews/ADB153", {
  │       method: "POST",
  │       headers: { "Authorization": "Bearer pdw-bcn-2026-rr-a8f3e1b9",
  │                  "Content-Type": "application/json" },
  │       body: JSON.stringify({ rating: 5, review: "Great!", user: "alice@example.com" })
  │     })
  ▼
External UGC API
  │  HTTP 201 { "success": true, "result": { "review": { ... } } }
  ▼
App Builder — returns to browser
     HTTP 201
     Headers: { Access-Control-Allow-Origin: *, ... }
     Body: { "success": true, "result": { "review": { ... } } }
  ▼
Browser (storefront renders the new review)
```

### Query Parameter Mapping

Since App Builder web action URLs are fixed paths (no dynamic path segments), SKU and IDs that would normally be path params in REST APIs are passed as query parameters:

| App Builder URL pattern | External API path |
|------------------------|-------------------|
| `…/get-reviews?sku=X` | `GET /api/reviews/X` |
| `…/create-review?sku=X` | `POST /api/reviews/X` |
| `…/delete-review?sku=X&reviewId=Y` | `DELETE /api/reviews/X/Y` |
| `…/create-answer?sku=X&questionId=Y` | `POST /api/questions/X/Y/answers` |
| `…/delete-answer?sku=X&questionId=Y&answerId=Z` | `DELETE /api/questions/X/Y/answers/Z` |

### Body Handling

App Builder web actions receive the raw body as a **base64-encoded string** in `params.__ow_body`. POST actions must decode it:

```javascript
const body = params.__ow_body
  ? JSON.parse(Buffer.from(params.__ow_body, 'base64').toString('utf-8'))
  : {};
```

GET and DELETE actions have no body.

---

## Environment Variables

| Variable | Purpose | Local Dev | Deployed |
|----------|---------|-----------|---------|
| `UGC_API_BEARER_TOKEN` | Bearer token for external UGC API | `.env` | App Builder action default param |
| `UGC_API_BASE_URL` | Base URL of external UGC API | `.env` | App Builder action default param |
| `LOG_LEVEL` | Runtime logging verbosity | `.env` (optional) | `debug` in actions.config.yaml |

---

## Code Style Conventions (from codebase analysis)

The existing codebase establishes these patterns that new UGC actions must follow:

| Convention | Pattern |
|-----------|---------|
| Module system | CommonJS (`require` / `module.exports`) |
| Logger | `const { Core } = require('@adobe/aio-sdk'); Core.Logger(name, { level })` |
| Log masking | Parameter names containing "token" or "secret" are auto-masked by `stringParameters()` |
| HTTP constants | `actions/constants.js` — `HTTP_OK`, `HTTP_BAD_REQUEST`, `HTTP_INTERNAL_ERROR` |
| Missing param check | `checkMissingRequestInputs()` from `actions/utils.js` (reusable) |
| Linter | Biome (`npm run code:lint:fix`) |
| Tests | Jest, config at `test/jest.config.js` |
| Exports | Named exports: `module.exports = { main }` or `module.exports = { functionName }` |

New UGC actions will import from `actions/constants.js` for HTTP status codes and use `Core.Logger` for structured logging. They will **not** use `actions/responses.js` (those helpers are designed for ISK event-driven patterns, not public proxy responses).

---

## Storage

No App Builder storage (State, Files, or Database) is used in this implementation.

**Rationale (BR-4):** Caching is explicitly deferred to a future iteration. Each action makes a fresh request to the external API. If caching is added, `aio-lib-state` with a short TTL (e.g., 60 seconds for read endpoints) would be the correct choice.

---

## Decisions Log

| ID | Decision | Rationale | Alternatives Considered |
|----|----------|-----------|------------------------|
| AD-1 | One `index.js` per action (no 6-file pattern) | Actions are simple proxy pass-throughs with no transformation layer. The ISK 6-file pattern adds unnecessary complexity for this use case. | Single monolithic action with routing; 6-file ISK pattern |
| AD-2 | `require-adobe-auth: false` + `final: true` | EDS storefront has no IMS context. `final: true` prevents token injection attacks despite public access. | API Mesh as authentication proxy; custom auth header from storefront |
| AD-3 | Native `fetch` (Node 22 built-in) | No additional HTTP dependency needed. Node 22 has stable built-in fetch. The project already has `node-fetch` and `got` as deps, but native fetch is cleaner for new code. | `node-fetch`, `got`, `axios` |
| AD-4 | Query params for SKU/IDs (not path segments) | App Builder web action URLs are fixed paths — dynamic path routing is not supported natively. Query params are idiomatic for App Builder. | API Mesh with path-based routing; single router action |
| AD-5 | Wildcard CORS (`*`) | Actions are publicly accessible and serve browser clients on multiple EDS domains. Token is server-side only; CORS origin restriction provides no additional security here. | Per-domain allowlist; `Referer`-based filtering |
| AD-6 | Shared `utils.js` within `actions/ugc/` | 12 actions share identical proxy logic. Centralizing avoids copy-paste drift. | Inline per-action; extend `actions/utils.js` |
| AD-7 | Forward external API status codes verbatim | Storefront needs accurate HTTP semantics (201 on create, 404 on not-found, etc.) to drive UI behavior. Normalizing to 200 would lose this signal. | Always return 200 with status in body |
| AD-8 | `502` for network errors (external API unreachable) | Semantically correct HTTP response for a failed upstream call. Differentiates from 500 (action logic error) and 4xx (client errors). | Return 500 for all errors |
| AD-9 | Separate `ugc` package in `app.config.yaml` | Keeps UGC actions isolated from ISK event-driven actions. Clean separation of concerns; easy to remove or version independently. | Add to existing `webhook` package; single flat package |

---

## Testing Strategy Recommendations

For the Tester skill:

### Unit Test Focus Areas

| File | What to Test |
|------|-------------|
| `utils.js` | `corsHeaders()` output, `missingParam()` response shape, `proxyRequest()` with mocked fetch |
| Each `index.js` | OPTIONS handling, missing param 400, token missing 500, successful proxy 200/201, external 404 passthrough, network error 502 |

### Mock Requirements

- `fetch` must be mocked (Jest `jest.fn()` or `nock`) — the project already uses `nock` for HTTP mocking
- Mock scenarios: success, 404, 400 validation error, network error (throw)

### Test File Structure

```
test/
└── actions/
    └── ugc/
        ├── utils.test.js
        ├── get-product-ugc.test.js
        ├── get-reviews.test.js
        ├── create-review.test.js
        ├── delete-review.test.js
        ├── get-ratings.test.js
        ├── create-rating.test.js
        ├── delete-rating.test.js
        ├── get-questions.test.js
        ├── create-question.test.js
        ├── delete-question.test.js
        ├── create-answer.test.js
        └── delete-answer.test.js
```

### Coverage Target

≥ 80% on all new files in `actions/ugc/`.

---

## Approvals

| Role | Name | Date |
|------|------|------|
| Architect | Adobe Commerce Solutions Architect | 2026-03-19 |
| Technical Lead | | |
