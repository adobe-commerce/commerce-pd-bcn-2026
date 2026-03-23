# Product UGC Middleware — Storefront Integration Guide

**Audience:** EDS / Edge Delivery storefront team
**Environment:** Stage
**Last updated:** 2026-03-19

---

## Overview

The Product UGC Middleware is a thin proxy layer running on Adobe I/O Runtime that exposes reviews, ratings, and Q&A data to the EDS storefront via browser-safe CORS endpoints.

**Why a proxy?** The underlying UGC API requires a bearer token that must never be exposed in client-side code. The middleware holds that token server-side and forwards requests on behalf of the browser.

```
Browser (EDS block) → App Builder proxy → UGC API
                       (token injected)
```

**What the storefront gets:**

- No authentication required — the proxy handles the token transparently
- CORS headers on every response (`Access-Control-Allow-Origin: *`)
- OPTIONS preflight handled automatically
- Upstream HTTP status codes forwarded verbatim (including 404, 400)
- Consistent JSON error shape on middleware failures

---

## Base URL

```
https://1899289-pd26bcn35-stage.adobeioruntime.net/api/v1/web/ugc
```

All endpoints below are relative to this base URL.

---

## Endpoint Summary

| Action | Method | Path | Required Query Params |
|--------|--------|------|-----------------------|
| **Get all UGC (PDP)** | GET | `/get-product-ugc` | `sku` |
| **Get reviews** | GET | `/get-reviews` | `sku` |
| **Get ratings** | GET | `/get-ratings` | `sku` |
| **Get questions** | GET | `/get-questions` | `sku` |
| **Create review** | POST | `/create-review` | `sku` |
| **Create rating** | POST | `/create-rating` | `sku` |
| **Create question** | POST | `/create-question` | `sku` |
| **Create answer** | POST | `/create-answer` | `sku`, `questionId` |
| **Delete review** | DELETE | `/delete-review` | `sku`, `reviewId` |
| **Delete rating** | DELETE | `/delete-rating` | `sku`, `ratingId` |
| **Delete question** | DELETE | `/delete-question` | `sku`, `questionId` |
| **Delete answer** | DELETE | `/delete-answer` | `sku`, `questionId`, `answerId` |

---

## Authentication

**None required from the browser.** Do not add an `Authorization` header to any request — the proxy injects the upstream API token automatically. Any extra headers you send are simply forwarded to the UGC API.

---

## CORS

All responses include:

```
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS
Access-Control-Allow-Headers: Content-Type
Content-Type: application/json
```

Preflight (`OPTIONS`) requests are handled automatically and return `200`.

---

## JavaScript Helper

Copy this module into your EDS project to get typed calls with error handling:

```javascript
// blocks/product-ugc/api.js

const BASE_URL =
  "https://1899289-pd26bcn35-stage.adobeioruntime.net/api/v1/web/ugc";

async function ugcFetch(action, queryParams, options = {}) {
  const url = new URL(`${BASE_URL}/${action}`);
  Object.entries(queryParams).forEach(([k, v]) => url.searchParams.set(k, v));

  const res = await fetch(url.toString(), {
    headers: { "Content-Type": "application/json" },
    ...options,
  });

  const data = await res.json();

  if (!res.ok) {
    const err = new Error(data.error ?? "UGC API error");
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data.result ?? data;
}

// ─── Reads ──────────────────────────────────────────────────────────────────

export const getProductUGC = (sku) =>
  ugcFetch("get-product-ugc", { sku });

export const getReviews = (sku) =>
  ugcFetch("get-reviews", { sku });

export const getRatings = (sku) =>
  ugcFetch("get-ratings", { sku });

export const getQuestions = (sku) =>
  ugcFetch("get-questions", { sku });

// ─── Writes ──────────────────────────────────────────────────────────────────

export const createReview = (sku, body) =>
  ugcFetch("create-review", { sku }, {
    method: "POST",
    body: JSON.stringify(body),
  });

export const createRating = (sku, body) =>
  ugcFetch("create-rating", { sku }, {
    method: "POST",
    body: JSON.stringify(body),
  });

export const createQuestion = (sku, body) =>
  ugcFetch("create-question", { sku }, {
    method: "POST",
    body: JSON.stringify(body),
  });

export const createAnswer = (sku, questionId, body) =>
  ugcFetch("create-answer", { sku, questionId }, {
    method: "POST",
    body: JSON.stringify(body),
  });

// ─── Deletes ─────────────────────────────────────────────────────────────────

export const deleteReview = (sku, reviewId) =>
  ugcFetch("delete-review", { sku, reviewId }, { method: "DELETE" });

export const deleteRating = (sku, ratingId) =>
  ugcFetch("delete-rating", { sku, ratingId }, { method: "DELETE" });

export const deleteQuestion = (sku, questionId) =>
  ugcFetch("delete-question", { sku, questionId }, { method: "DELETE" });

export const deleteAnswer = (sku, questionId, answerId) =>
  ugcFetch("delete-answer", { sku, questionId, answerId }, { method: "DELETE" });
```

---

## Endpoint Reference

### GET `/get-product-ugc?sku={sku}`

**Recommended for product detail pages.** Returns all UGC for a SKU in a single call: reviews, ratings summary, and questions with nested answers.

```javascript
import { getProductUGC } from "./api.js";

const sku = "ADB153";
const ugc = await getProductUGC(sku);

// ugc.reviews.items     — array of review objects
// ugc.reviews.count     — total review count
// ugc.ratings.averageRating  — number 0–5
// ugc.ratings.count          — total ratings
// ugc.ratings.distribution   — { "1": n, "2": n, ... "5": n }
// ugc.ratings.items     — array of individual rating objects
// ugc.questions.items   — array of question objects (with nested answers[])
// ugc.questions.count   — total question count
```

**Example response:**

```json
{
  "sku": "ADB153",
  "reviews": {
    "items": [
      {
        "id": "b15a7691-7f69-4f84-9af5-873972bc9898",
        "sku": "ADB153",
        "rating": 5,
        "review": "Great product, highly recommend!",
        "user": "shopper@example.com",
        "createdAt": "2026-03-16T23:46:22.258Z"
      }
    ],
    "count": 1
  },
  "ratings": {
    "averageRating": 4,
    "count": 2,
    "distribution": { "1": 0, "2": 0, "3": 1, "4": 0, "5": 1 },
    "items": [...]
  },
  "questions": {
    "items": [
      {
        "id": "fc6add6e-e9a1-4ed4-8c18-009123b69bd5",
        "sku": "ADB153",
        "content": "Does this come in other colors?",
        "user": "curious@example.com",
        "createdAt": "2026-03-16T23:46:24.313Z",
        "answers": [
          {
            "id": "26eec95a-d9a3-47e1-bd57-e4b11f7642b0",
            "content": "Yes, it comes in blue and red as well.",
            "user": "seller@example.com",
            "createdAt": "2026-03-16T23:46:32.351Z"
          }
        ]
      }
    ],
    "count": 1
  }
}
```

> **Empty state:** A brand-new SKU returns the same shape with empty arrays and `count: 0` — never a 404. Safe to render immediately without a null check on the collections.

---

### GET `/get-reviews?sku={sku}`

```javascript
const { reviews, count } = await getReviews("ADB153");
// reviews — Review[]
// count   — number
```

**Review object:**

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | UUID |
| `sku` | string | Product SKU |
| `rating` | number | Integer 1–5 |
| `review` | string | Review text |
| `user` | string | Submitter email |
| `createdAt` | string | ISO 8601 |

---

### GET `/get-ratings?sku={sku}`

```javascript
const { summary } = await getRatings("ADB153");
// summary.averageRating  — number
// summary.count          — number
// summary.distribution   — { "1": n, ..., "5": n }
// summary.ratings        — Rating[]
```

**Rating object:**

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | UUID |
| `sku` | string | Product SKU |
| `rating` | number | Integer 1–5 |
| `user` | string | Submitter email |
| `createdAt` | string | ISO 8601 |

---

### GET `/get-questions?sku={sku}`

```javascript
const { questions, count } = await getQuestions("ADB153");
// questions — Question[] (each has answers: Answer[])
```

**Question object:**

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | UUID |
| `sku` | string | Product SKU |
| `content` | string | Question text |
| `user` | string | Submitter email |
| `createdAt` | string | ISO 8601 |
| `answers` | Answer[] | Nested answers (may be empty) |

**Answer object:**

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | UUID |
| `content` | string | Answer text |
| `user` | string | Submitter email |
| `createdAt` | string | ISO 8601 |

---

### POST `/create-review?sku={sku}`

```javascript
const result = await createReview("ADB153", {
  rating: 4,         // integer, 1–5 (required)
  review: "Great product, easy to use.",  // string (required)
  user: "shopper@example.com",            // string (required)
});
// result.review — the created Review object (includes id, createdAt)
```

> **Content-Type:** Send `application/json`. The proxy forwards the body verbatim.

---

### POST `/create-rating?sku={sku}`

```javascript
const result = await createRating("ADB153", {
  rating: 5,   // integer, 1–5 (required)
  user: "fan@example.com",  // string (required)
});
// result.rating — the created Rating object
```

---

### POST `/create-question?sku={sku}`

```javascript
const result = await createQuestion("ADB153", {
  content: "Does this come in other colors?",  // string (required)
  user: "curious@example.com",                 // string (required)
});
// result.question — the created Question object (answers: [])
```

---

### POST `/create-answer?sku={sku}&questionId={questionId}`

The `questionId` is the `id` from the parent question object.

```javascript
const result = await createAnswer(
  "ADB153",
  "fc6add6e-e9a1-4ed4-8c18-009123b69bd5",
  {
    content: "Yes, it also comes in blue.",  // string (required)
    user: "seller@example.com",              // string (required)
  }
);
// result.answer — the created Answer object
```

> If the `questionId` does not exist, the UGC API returns `404` which is forwarded to the browser verbatim.

---

### DELETE `/delete-review?sku={sku}&reviewId={reviewId}`

```javascript
await deleteReview("ADB153", "b15a7691-7f69-4f84-9af5-873972bc9898");
// Returns the deleted Review object on success
// Throws with status 404 if reviewId not found
```

---

### DELETE `/delete-rating?sku={sku}&ratingId={ratingId}`

```javascript
await deleteRating("ADB153", "3c203d00-1990-4bd3-9748-a385ea9c9dd5");
```

---

### DELETE `/delete-question?sku={sku}&questionId={questionId}`

```javascript
await deleteQuestion("ADB153", "fc6add6e-e9a1-4ed4-8c18-009123b69bd5");
// Deleting a question also removes all its answers.
```

---

### DELETE `/delete-answer?sku={sku}&questionId={questionId}&answerId={answerId}`

```javascript
await deleteAnswer(
  "ADB153",
  "fc6add6e-e9a1-4ed4-8c18-009123b69bd5",
  "26eec95a-d9a3-47e1-bd57-e4b11f7642b0"
);
```

---

## Error Handling

### Middleware error codes

These are returned by the proxy itself before reaching the UGC API:

| HTTP | Condition | `error` field |
|------|-----------|---------------|
| `400` | Missing required query param (`sku`, `questionId`, etc.) | `"Missing required parameter: sku"` |
| `400` | Malformed request body (cannot parse JSON) | `"Invalid request body"` |
| `500` | Proxy misconfigured (token not set server-side) | `"UGC API token not configured"` |
| `502` | UGC API unreachable (network error) | `"External API unavailable"` |

All middleware errors include CORS headers so the browser can read the body.

### UGC API error codes (forwarded verbatim)

| HTTP | Condition |
|------|-----------|
| `400` | Validation error (missing fields, rating out of 1–5 range, non-integer rating) |
| `404` | Resource not found (delete/answer on a missing ID) |

The proxy passes through the UGC API's status code and body unchanged.

### Recommended error handling pattern

```javascript
import { getProductUGC, createReview } from "./api.js";

// ─── Loading UGC on page load ────────────────────────────────────────────────
async function loadUGC(sku) {
  try {
    return await getProductUGC(sku);
  } catch (err) {
    if (err.status === 502) {
      console.error("UGC service temporarily unavailable");
    } else {
      console.error("Failed to load UGC:", err.message);
    }
    // Return safe empty state so the block still renders
    return {
      reviews: { items: [], count: 0 },
      ratings: { averageRating: 0, count: 0, distribution: {}, items: [] },
      questions: { items: [], count: 0 },
    };
  }
}

// ─── Form submission ──────────────────────────────────────────────────────────
async function submitReview(sku, formData) {
  try {
    const result = await createReview(sku, {
      rating: Number(formData.get("rating")),
      review: formData.get("review"),
      user: formData.get("email"),
    });
    return { success: true, review: result.review };
  } catch (err) {
    if (err.status === 400) {
      // Validation failure — surface the UGC API's errors array if present
      const validationErrors = err.data?.errors ?? [];
      return { success: false, validationErrors };
    }
    return { success: false, error: "Submission failed, please try again." };
  }
}
```

---

## Common Patterns

### Loading the PDP UGC block

Prefer `get-product-ugc` over three separate calls — it's a single round-trip:

```javascript
// block/product-ratings/product-ratings.js
import { getProductUGC } from "../product-ugc/api.js";

export default async function decorate(block) {
  const sku = block.dataset.sku; // set via data attribute or metadata

  const ugc = await loadUGC(sku).catch(() => null);
  if (!ugc) {
    block.textContent = "Reviews unavailable.";
    return;
  }

  renderStars(block, ugc.ratings.averageRating, ugc.ratings.count);
  renderReviews(block, ugc.reviews.items);
  renderQuestions(block, ugc.questions.items);
}
```

### Star rating display

```javascript
function renderStars(container, average, count) {
  const stars = document.createElement("div");
  stars.className = "ugc-stars";
  stars.setAttribute("aria-label", `${average} out of 5 stars (${count} ratings)`);
  // Render filled/half/empty stars based on Math.round(average)
  container.prepend(stars);
}
```

### Displaying questions with nested answers

```javascript
function renderQuestions(container, questions) {
  if (!questions.length) return;

  const list = document.createElement("ul");
  list.className = "ugc-questions";

  questions.forEach(({ id, content, user, createdAt, answers }) => {
    const item = document.createElement("li");
    item.innerHTML = `
      <p class="ugc-question-text">${escapeHtml(content)}</p>
      <small>Asked by ${escapeHtml(user)} on ${new Date(createdAt).toLocaleDateString()}</small>
      ${answers.length ? renderAnswers(answers) : ""}
    `;
    list.appendChild(item);
  });

  container.appendChild(list);
}

function renderAnswers(answers) {
  return `<ul class="ugc-answers">${answers
    .map(
      ({ content, user, createdAt }) => `
    <li>
      <p>${escapeHtml(content)}</p>
      <small>${escapeHtml(user)} · ${new Date(createdAt).toLocaleDateString()}</small>
    </li>`
    )
    .join("")}</ul>`;
}
```

---

## Edge Cases

| Scenario | Behaviour |
|----------|-----------|
| Unknown / new SKU | Returns empty arrays with `count: 0` — never a `404` |
| Rating out of 1–5 | UGC API returns `400` with a `errors[]` array describing the violation |
| Non-integer rating (e.g. `3.5`) | UGC API returns `400` — `expected: "integer", received: "float"` |
| `questionId` not found on `create-answer` | UGC API returns `404 Question not found`, forwarded to browser |
| Delete non-existent resource | UGC API returns `404`, forwarded to browser |
| Proxy token not configured | Returns `500` (server-side config issue, not a browser error) |
| UGC API network failure | Returns `502` — implement a fallback empty state |

---

## Troubleshooting

**`400 Missing required parameter: sku`**
The `sku` query parameter is absent or empty. Verify the SKU is appended to the URL: `?sku=ADB153`.

**`400 Missing required parameter: questionId`** (create-answer)
Both `sku` and `questionId` must be in the query string: `?sku=ADB153&questionId=<uuid>`.

**`400` from the UGC API on a POST**
Check the request body against the field requirements above. Common causes: missing `review`/`content`/`user` field, or `rating` outside the 1–5 integer range.

**`502 External API unavailable`**
The UGC API is unreachable from the proxy. This is transient — render a graceful empty state and retry on the next page load. If persistent, contact the backend team.

**`500 UGC API token not configured`**
The server-side bearer token is missing from the deployed action. This is a deployment configuration issue — not something the storefront can fix. Contact the backend team.

**CORS error in the browser console**
All responses include `Access-Control-Allow-Origin: *`. If you're seeing a CORS error it most likely means the request URL is wrong (typo in the base URL) and the response came from a different origin (e.g. an error page). Double-check the endpoint path.

---

## Environment URLs

| Environment | Base URL |
|-------------|----------|
| **Stage** | `https://1899289-pd26bcn35-stage.adobeioruntime.net/api/v1/web/ugc` |
| Production | _TBD — update after production deployment_ |
