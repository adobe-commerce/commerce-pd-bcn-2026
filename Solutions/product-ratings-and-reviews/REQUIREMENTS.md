# Extension Requirements: Product UGC Middleware

## Document Control

| Field | Value |
|-------|-------|
| **Version** | 1.0 |
| **Status** | approved |
| **Last Updated** | 2026-03-19 |
| **Product Manager** | Adobe Commerce Solutions Architect |
| **Stakeholders** | Storefront Team, Commerce Platform Team |

---

## Executive Summary

### Business Objective

Build a set of publicly accessible App Builder web actions that act as a secure middleware layer between an Edge Delivery Services (EDS) storefront and an external Product UGC (User-Generated Content) API. The middleware handles all authentication to the external API server-side, so the storefront can display and submit reviews, ratings, and Q&A without ever handling or exposing the external API's Bearer token.

### Priority

**Level**: high
**Justification**: UGC (reviews, ratings, Q&A) is a critical conversion driver on product detail pages. Without this middleware, the external API Bearer token would have to be exposed client-side, creating a significant security vulnerability.

### Success Criteria

1. All 12 UGC API endpoints are proxied via App Builder web actions
2. EDS storefront can read and write reviews, ratings, and Q&A without possessing or seeing the external API Bearer token
3. Actions respond within 3 seconds under normal conditions
4. CORS headers are set correctly so EDS domains can call actions directly from the browser

### KPIs

- Zero credential exposure incidents (Bearer token never appears in storefront code or network responses)
- Action cold-start + proxy round-trip ≤ 3 s (P95)
- HTTP status codes from external API faithfully forwarded to storefront

---

## Technical Context

| Aspect | Value |
|--------|-------|
| **Platform** | saas |
| **Commerce Version** | Cloud Service (SaaS — versionless) |
| **App Builder Project** | Existing ISK-based project; UGC actions added as new package |
| **Runtime** | nodejs:22 |
| **Storefront** | Edge Delivery Services (EDS) — browser-based JS calls actions directly |

### Constraints

- Actions **MUST** be publicly accessible (`web: 'yes'`, `require-adobe-auth: false`) — EDS storefront has no IMS context
- The external API Bearer token **MUST NEVER** appear in storefront code, HTML, or network responses (except as `Authorization` header in server-to-server calls inside the action)
- CORS headers **MUST** allow EDS origin domains (`*.hlx.page`, `*.hlx.live`, `*.aem.page`, `*.aem.live`) and localhost for development
- No new npm dependencies are permitted beyond those already installed; use Node.js built-in `fetch` (available in Node 22)
- SKU is a free-form URL-safe string; no validation beyond non-empty required
- This feature does **not** use Commerce I/O Events — it is a synchronous request/response proxy only

---

## Integration Requirements

### External System: Product UGC API

| Aspect | Value |
|--------|-------|
| **Purpose** | Store and retrieve product reviews, ratings, and Q&A |
| **Type** | Custom REST API (third-party service) |
| **API Type** | REST / JSON |
| **Base URL** | `https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev` |
| **Authentication** | Bearer token (static, service-to-service) |
| **API Documentation** | `docs/PRODUCT_RATINGS_AND_REVIEWS.md` |
| **Interactive Docs** | `https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/` |
| **Environment** | Single environment (no separate sandbox/prod URLs) |
| **Rate Limits** | Not documented — implement optimistic path, no retry logic required for MVP |

#### External API Credential

| Env Var | Value | Storage |
|---------|-------|---------|
| `UGC_API_BEARER_TOKEN` | `pdw-bcn-2026-rr-a8f3e1b9` | `.env` (local), App Builder action secret (deployed) |

#### Supported Endpoints

| Method | External Path | Operation |
|--------|--------------|-----------|
| GET | `/api/product-ugc/:sku` | Get full UGC summary (reviews + ratings + Q&A) |
| GET | `/api/reviews/:sku` | List reviews for SKU |
| POST | `/api/reviews/:sku` | Create review |
| DELETE | `/api/reviews/:sku/:reviewId` | Delete review |
| GET | `/api/ratings/:sku` | Get ratings summary |
| POST | `/api/ratings/:sku` | Create rating |
| DELETE | `/api/ratings/:sku/:ratingId` | Delete rating |
| GET | `/api/questions/:sku` | List questions |
| POST | `/api/questions/:sku` | Create question |
| DELETE | `/api/questions/:sku/:questionId` | Delete question |
| POST | `/api/questions/:sku/:questionId/answers` | Create answer to a question |
| DELETE | `/api/questions/:sku/:questionId/answers/:answerId` | Delete answer |

#### External API Response Contract

All responses use a consistent envelope:

```json
// Success
{ "success": true, "result": { ... } }

// Error
{ "success": false, "error": "Human-readable message" }

// Validation error (HTTP 400)
{ "success": false, "result": {}, "errors": [ { "code": "...", "message": "...", "path": [...] } ] }
```

HTTP status codes used by external API: `200`, `201`, `400`, `401`, `403`, `404`.

---

## Functional Requirements

### FR-1: Get Product UGC Summary

**Description**: Proxy `GET /api/product-ugc/:sku` to return all reviews, ratings, and Q&A for a product SKU in a single call. This is the primary endpoint for product detail pages.

**User Story**: As an EDS storefront, I want to fetch all UGC for a product in one request so I can render the complete reviews section efficiently.

**Web Action**: `GET ugc/get-product-ugc` (query param: `sku`)

**Acceptance Criteria**:
- [ ] **Given** a valid SKU, **when** the action is called, **then** it returns `200` with the UGC summary from the external API
- [ ] **Given** a SKU with no UGC data, **when** the action is called, **then** it returns `200` with empty collections (no 404)
- [ ] **Given** no `sku` query param, **when** the action is called, **then** it returns `400` with a descriptive error message
- [ ] **Given** the external API returns an error, **when** the action is called, **then** the HTTP status and error body are forwarded to the caller

---

### FR-2: List Reviews

**Description**: Proxy `GET /api/reviews/:sku` to return all reviews for a product SKU.

**Web Action**: `GET ugc/get-reviews` (query param: `sku`)

**Acceptance Criteria**:
- [ ] **Given** a valid SKU, **when** the action is called, **then** it returns the review list with `count`
- [ ] **Given** a SKU with no reviews, **when** the action is called, **then** it returns `{ reviews: [], count: 0 }`
- [ ] **Given** no `sku` param, **when** the action is called, **then** it returns `400`

---

### FR-3: Create Review

**Description**: Proxy `POST /api/reviews/:sku` to submit a new product review. The storefront passes `rating` (1–5 integer), `review` (text), and `user` (email) in the request body.

**Web Action**: `POST ugc/create-review` (query param: `sku`, body: `{ rating, review, user }`)

**Request Body Fields**:
| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `rating` | number | Yes | Integer 1–5 |
| `review` | string | Yes | Non-empty |
| `user` | string | Yes | Non-empty (email) |

**Acceptance Criteria**:
- [ ] **Given** a valid body and SKU, **when** the action is called, **then** it returns `201` with the created review object
- [ ] **Given** a rating outside 1–5, **when** the action is called, **then** the external API's `400` validation error is forwarded
- [ ] **Given** missing required fields, **when** the action is called, **then** the `400` validation error from the external API is forwarded
- [ ] **Given** no `sku` param, **when** the action is called, **then** it returns `400` before calling the external API

---

### FR-4: Delete Review

**Description**: Proxy `DELETE /api/reviews/:sku/:reviewId` to remove a review.

**Web Action**: `DELETE ugc/delete-review` (query params: `sku`, `reviewId`)

**Acceptance Criteria**:
- [ ] **Given** a valid SKU and reviewId, **when** the action is called, **then** it returns `200` with the deleted review object
- [ ] **Given** a non-existent reviewId, **when** the action is called, **then** it returns `404`
- [ ] **Given** missing `sku` or `reviewId` params, **when** the action is called, **then** it returns `400`

---

### FR-5: Get Ratings Summary

**Description**: Proxy `GET /api/ratings/:sku` to return the aggregate rating (average, distribution, individual ratings).

**Web Action**: `GET ugc/get-ratings` (query param: `sku`)

**Acceptance Criteria**:
- [ ] **Given** a valid SKU with ratings, **when** the action is called, **then** it returns the summary with `averageRating`, `count`, `distribution`, and `ratings` array
- [ ] **Given** a SKU with no ratings, **when** the action is called, **then** it returns `averageRating: 0`, `count: 0`, empty distribution and array
- [ ] **Given** no `sku` param, **when** the action is called, **then** it returns `400`

---

### FR-6: Create Rating

**Description**: Proxy `POST /api/ratings/:sku` to submit a standalone numeric rating (without review text).

**Web Action**: `POST ugc/create-rating` (query param: `sku`, body: `{ rating, user }`)

**Request Body Fields**:
| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `rating` | number | Yes | Integer 1–5 |
| `user` | string | Yes | Non-empty (email) |

**Acceptance Criteria**:
- [ ] **Given** a valid body and SKU, **when** the action is called, **then** it returns `201` with the created rating object
- [ ] **Given** a non-integer or out-of-range rating, **when** the action is called, **then** the `400` validation error is forwarded
- [ ] **Given** no `sku` param, **when** the action is called, **then** it returns `400`

---

### FR-7: Delete Rating

**Description**: Proxy `DELETE /api/ratings/:sku/:ratingId` to remove a standalone rating.

**Web Action**: `DELETE ugc/delete-rating` (query params: `sku`, `ratingId`)

**Acceptance Criteria**:
- [ ] **Given** a valid SKU and ratingId, **when** the action is called, **then** it returns `200` with the deleted rating object
- [ ] **Given** a non-existent ratingId, **when** the action is called, **then** it returns `404`
- [ ] **Given** missing params, **when** the action is called, **then** it returns `400`

---

### FR-8: List Questions

**Description**: Proxy `GET /api/questions/:sku` to return all questions and their nested answers.

**Web Action**: `GET ugc/get-questions` (query param: `sku`)

**Acceptance Criteria**:
- [ ] **Given** a valid SKU, **when** the action is called, **then** it returns questions array with nested `answers` per question
- [ ] **Given** a SKU with no questions, **when** the action is called, **then** it returns `{ questions: [], count: 0 }`
- [ ] **Given** no `sku` param, **when** the action is called, **then** it returns `400`

---

### FR-9: Create Question

**Description**: Proxy `POST /api/questions/:sku` to submit a new product question.

**Web Action**: `POST ugc/create-question` (query param: `sku`, body: `{ content, user }`)

**Request Body Fields**:
| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `content` | string | Yes | Non-empty |
| `user` | string | Yes | Non-empty (email) |

**Acceptance Criteria**:
- [ ] **Given** a valid body and SKU, **when** the action is called, **then** it returns `201` with the created question object (including empty `answers` array)
- [ ] **Given** missing fields, **when** the action is called, **then** the `400` validation error is forwarded
- [ ] **Given** no `sku` param, **when** the action is called, **then** it returns `400`

---

### FR-10: Delete Question

**Description**: Proxy `DELETE /api/questions/:sku/:questionId`. Deleting a question also removes all its answers (handled by external API).

**Web Action**: `DELETE ugc/delete-question` (query params: `sku`, `questionId`)

**Acceptance Criteria**:
- [ ] **Given** a valid SKU and questionId, **when** the action is called, **then** it returns `200` with the deleted question object
- [ ] **Given** a non-existent questionId, **when** the action is called, **then** it returns `404`
- [ ] **Given** missing params, **when** the action is called, **then** it returns `400`

---

### FR-11: Create Answer

**Description**: Proxy `POST /api/questions/:sku/:questionId/answers` to submit an answer to an existing question.

**Web Action**: `POST ugc/create-answer` (query params: `sku`, `questionId`; body: `{ content, user }`)

**Request Body Fields**:
| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `content` | string | Yes | Non-empty |
| `user` | string | Yes | Non-empty (email) |

**Acceptance Criteria**:
- [ ] **Given** a valid body, SKU, and questionId, **when** the action is called, **then** it returns `201` with the created answer object
- [ ] **Given** a non-existent questionId, **when** the action is called, **then** it returns `404`
- [ ] **Given** missing `sku` or `questionId` params, **when** the action is called, **then** it returns `400`

---

### FR-12: Delete Answer

**Description**: Proxy `DELETE /api/questions/:sku/:questionId/answers/:answerId` to remove a specific answer.

**Web Action**: `DELETE ugc/delete-answer` (query params: `sku`, `questionId`, `answerId`)

**Acceptance Criteria**:
- [ ] **Given** valid params, **when** the action is called, **then** it returns `200` with the deleted answer object
- [ ] **Given** non-existent questionId, **when** the action is called, **then** it returns `404`
- [ ] **Given** non-existent answerId, **when** the action is called, **then** it returns `404`
- [ ] **Given** missing params, **when** the action is called, **then** it returns `400`

---

### FR-13: Authentication Shielding

**Description**: All actions add the `Authorization: Bearer <UGC_API_BEARER_TOKEN>` header to every outbound request to the external API. The token is read from the action's input parameter (set in `app.config.yaml` via `$UGC_API_BEARER_TOKEN`). The token is never echoed back in any response.

**Acceptance Criteria**:
- [ ] **Given** the `UGC_API_BEARER_TOKEN` env var is set, **when** any action calls the external API, **then** the Bearer token is included in the `Authorization` header
- [ ] **Given** the `UGC_API_BEARER_TOKEN` env var is missing, **when** any action is invoked, **then** it returns `500` with a descriptive error (without exposing the expected token value)
- [ ] **Given** any action response, **then** the Bearer token does NOT appear anywhere in the response body or headers returned to the storefront

---

### FR-14: CORS Support

**Description**: All actions return CORS headers allowing EDS storefront domains to call them from the browser.

**Allowed Origins**: `*.hlx.page`, `*.hlx.live`, `*.aem.page`, `*.aem.live`, `http://localhost:3000`, `http://localhost:8080`

**Required CORS Headers**:
- `Access-Control-Allow-Origin: *` (wildcard acceptable for public read actions; refine per org policy)
- `Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type`

**Acceptance Criteria**:
- [ ] **Given** a preflight OPTIONS request, **when** any action receives it, **then** it returns `200` with the CORS headers and an empty body
- [ ] **Given** any GET/POST/DELETE request from an EDS domain, **when** the action responds, **then** CORS headers are present

---

## Business Rules

### BR-1: Token Isolation

The `UGC_API_BEARER_TOKEN` must only flow **into** the external API request. It must not flow **out** in any response, log statement, or error message. Structured logging may record that auth was applied but must never log the token value.

### BR-2: Error Passthrough

HTTP status codes and error bodies returned by the external API must be forwarded faithfully to the storefront. The middleware must not swallow errors or convert them to generic 500 responses, except when the external API is unreachable (network error), in which case a `502 Bad Gateway` with a generic message is returned.

### BR-3: Input Validation (Pre-flight)

Before calling the external API, each action must validate that required query parameters are present and non-empty. If validation fails, return `400` immediately without calling the external API. This prevents unnecessary outbound calls and provides faster feedback.

### BR-4: No Caching (MVP)

Actions must not cache external API responses for this MVP. Each action invocation makes a fresh request to the external API. Caching can be added in a future iteration using `aio-lib-state`.

### BR-5: HTTP Method Handling

App Builder web actions receive the HTTP method via `__ow_method`. Each action must check that the incoming method matches its intended operation and return `405 Method Not Allowed` for unexpected methods.

---

## Data Requirements

### Environment Variables

| Variable | Description | Required | Example |
|----------|-------------|----------|---------|
| `UGC_API_BEARER_TOKEN` | Bearer token for external UGC API | **Yes** | `pdw-bcn-2026-rr-a8f3e1b9` |
| `UGC_API_BASE_URL` | Base URL of the external UGC API | **Yes** | `https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev` |

Both variables must be added to `env.dist` (with placeholder values) and referenced in `app.config.yaml` as `$UGC_API_BEARER_TOKEN` and `$UGC_API_BASE_URL`.

### App Builder Action Package

New actions live under a dedicated package in `app.config.yaml`:

```yaml
ugc:
  license: Apache-2.0
  actions:
    $include: ./actions/ugc/actions.config.yaml
```

### Action Directory Structure

```
actions/
└── ugc/
    ├── actions.config.yaml     # Package-level action declarations
    ├── utils.js                # Shared: fetch wrapper, CORS headers, param validation
    ├── get-product-ugc/
    │   └── index.js
    ├── get-reviews/
    │   └── index.js
    ├── create-review/
    │   └── index.js
    ├── delete-review/
    │   └── index.js
    ├── get-ratings/
    │   └── index.js
    ├── create-rating/
    │   └── index.js
    ├── delete-rating/
    │   └── index.js
    ├── get-questions/
    │   └── index.js
    ├── create-question/
    │   └── index.js
    ├── delete-question/
    │   └── index.js
    ├── create-answer/
    │   └── index.js
    └── delete-answer/
        └── index.js
```

A shared `utils.js` provides:
- `proxyRequest(url, method, token, body?)` — wraps fetch with Bearer auth
- `corsHeaders()` — returns standard CORS header object
- `missingParam(name)` — returns a `400` response object

---

## Non-Functional Requirements

### Performance
- **Target latency**: ≤ 3 s P95 (action runtime + external API round-trip)
- **Action timeout**: 30 s (App Builder default is sufficient)
- **Action memory**: 256 MB (default)
- No retry logic required for MVP; network errors return `502`

### Security
- Bearer token stored as App Builder action secret, injected via `inputs` in `app.config.yaml`
- Bearer token never logged, never returned in responses
- No PII logging (user email is never logged)
- Actions are public by design — no authentication required from storefront callers

### Reliability
- No retry logic for MVP (BR-4 above)
- External API errors forwarded as-is (BR-2 above)

---

## Error Handling & Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Missing required query param | `400 Bad Request` with `{ error: "Missing required parameter: <name>" }` |
| External API unreachable (network error) | `502 Bad Gateway` with `{ error: "External API unavailable" }` |
| External API returns 4xx | Forward status code and response body exactly |
| External API returns 5xx | Forward status code and response body exactly |
| `UGC_API_BEARER_TOKEN` env var not set | `500 Internal Server Error` with `{ error: "UGC API token not configured" }` |
| OPTIONS preflight request | `200 OK` with CORS headers and empty body |
| Wrong HTTP method for action | `405 Method Not Allowed` |

---

## Testing Requirements

- **Unit tests** for each action's `index.js` mocking the external API calls
- **Unit tests** for `utils.js` helper functions
- **Target coverage**: ≥ 80%
- Test files located in `test/actions/ugc/`
- Tests must verify: param validation, correct Bearer header injection, status code passthrough, CORS header presence

---

## Acceptance Criteria (Master Checklist)

### Functional
- [ ] FR-1 through FR-12: All 12 UGC proxy endpoints implemented and returning correct data
- [ ] FR-13: Bearer token never exposed in any response or log
- [ ] FR-14: CORS headers present on all responses including OPTIONS preflight

### Technical
- [ ] All actions declared as `web: 'yes'` with `require-adobe-auth: false`
- [ ] `UGC_API_BEARER_TOKEN` and `UGC_API_BASE_URL` added to `env.dist`
- [ ] New `ugc` package added to `app.config.yaml`
- [ ] `utils.js` shared helper implemented with fetch wrapper and CORS helper
- [ ] Code coverage ≥ 80% on new action files
- [ ] All tests passing
- [ ] No hardcoded credentials in any file

### Security
- [ ] Bearer token sourced from env var, not hardcoded
- [ ] Token absent from all action responses
- [ ] Token absent from structured logs

### Deployment
- [ ] `env.dist` updated with `UGC_API_BEARER_TOKEN=` and `UGC_API_BASE_URL=` placeholders
- [ ] Actions deployable via `aio app deploy` without errors

---

## Risks & Mitigation

### RISK-1: External API Availability

**Risk**: The external UGC API (`pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev`) is a demo API that may be unavailable or rate-limited.
**Likelihood**: Medium
**Impact**: Medium
**Mitigation**: Actions forward 5xx errors transparently. Storefront should implement graceful degradation (e.g., hide UGC section if API returns error).

### RISK-2: CORS Policy Too Permissive

**Risk**: Using `Access-Control-Allow-Origin: *` allows any origin to call the write endpoints (create/delete), enabling spam submissions.
**Likelihood**: Low (API key is still required on the backend; all writes go through the middleware)
**Impact**: Low
**Mitigation**: For MVP, wildcard CORS is acceptable since the external API itself has no per-user auth. Future: add rate limiting or origin restriction.

---

## Appendix: External API Quick Reference

**Base URL**: `https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev`
**Auth header**: `Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9`
**Full contract**: `docs/PRODUCT_RATINGS_AND_REVIEWS.md`

| Action | App Builder Endpoint | External API |
|--------|---------------------|--------------|
| Get UGC summary | `GET /ugc/get-product-ugc?sku=X` | `GET /api/product-ugc/X` |
| List reviews | `GET /ugc/get-reviews?sku=X` | `GET /api/reviews/X` |
| Create review | `POST /ugc/create-review?sku=X` | `POST /api/reviews/X` |
| Delete review | `DELETE /ugc/delete-review?sku=X&reviewId=Y` | `DELETE /api/reviews/X/Y` |
| Get ratings | `GET /ugc/get-ratings?sku=X` | `GET /api/ratings/X` |
| Create rating | `POST /ugc/create-rating?sku=X` | `POST /api/ratings/X` |
| Delete rating | `DELETE /ugc/delete-rating?sku=X&ratingId=Y` | `DELETE /api/ratings/X/Y` |
| List questions | `GET /ugc/get-questions?sku=X` | `GET /api/questions/X` |
| Create question | `POST /ugc/create-question?sku=X` | `POST /api/questions/X` |
| Delete question | `DELETE /ugc/delete-question?sku=X&questionId=Y` | `DELETE /api/questions/X/Y` |
| Create answer | `POST /ugc/create-answer?sku=X&questionId=Y` | `POST /api/questions/X/Y/answers` |
| Delete answer | `DELETE /ugc/delete-answer?sku=X&questionId=Y&answerId=Z` | `DELETE /api/questions/X/Y/answers/Z` |
