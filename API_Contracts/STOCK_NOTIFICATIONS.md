# Stock Notifications — API Contract

**Base URL:** `https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev`

**Interactive OpenAPI Docs:** `https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/`

---

## Table of Contents

- [Authentication](#authentication)
- [Common Response Shapes](#common-response-shapes)
- [Stock Notifications API](#stock-notifications-api)
  - [Check Subscription Status](#check-subscription-status)
  - [Subscribe / Unsubscribe](#subscribe--unsubscribe)
  - [Send Back-in-Stock Notifications](#send-back-in-stock-notifications)
- [Error Reference](#error-reference)
- [Edge Cases](#edge-cases)

---

## Authentication

**All endpoints** require a static API key passed as a Bearer token. This is a service-to-service (S2S) API — the calling service is responsible for handling unauthenticated storefront flows on its side.

```
Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9
```

Store this key as an environment secret in your integration layer (e.g., Adobe App Builder `.env` or action parameter). Do not expose it in client-side code.

### Auth Error Responses

**Missing header → 401:**

```bash
curl https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/stock-notifications/ADB153?email=test@example.com
```

```json
{
  "success": false,
  "error": "Missing Authorization header"
}
```

**Invalid key → 403:**

```bash
curl https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/stock-notifications/ADB153?email=test@example.com \
  -H "Authorization: Bearer wrong-token"
```

```json
{
  "success": false,
  "error": "Invalid API key"
}
```

---

## Common Response Shapes

### Success

```json
{
  "success": true,
  "result": { ... }
}
```

### Error

```json
{
  "success": false,
  "error": "Human-readable error message"
}
```

### Validation Error

Returned when request body fails Zod schema validation (HTTP 400):

```json
{
  "success": false,
  "result": {},
  "errors": [
    {
      "code": "invalid_type",
      "expected": "string",
      "received": "undefined",
      "path": ["body", "email"],
      "message": "Required"
    }
  ]
}
```

---

## Stock Notifications API

Users can subscribe to back-in-stock notifications for a product. When a product is restocked, a bulk notification can be triggered to email all subscribers.

### How It Works

1. **User subscribes** via POST with `subscribed: true` — a confirmation email is sent.
2. **UI checks status** via GET — if already subscribed, show "You're already subscribed" instead of the subscribe button.
3. **User unsubscribes** via POST with `subscribed: false` — an unsubscribe confirmation email is sent.
4. **Product restocked** — trigger POST notify to send back-in-stock emails to all subscribers.

---

### Check Subscription Status

```
GET /api/stock-notifications/:sku?email=:email
```

**Auth required:** Yes

**Query parameters:**

| Parameter | Type   | Required | Description                |
| --------- | ------ | -------- | -------------------------- |
| `email`   | string | Yes      | Email address to check     |

**curl:**

```bash
curl "https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/stock-notifications/ADB153?email=shopper@example.com" \
  -H "Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9"
```

**Response (200) — not subscribed:**

```json
{
  "success": true,
  "result": {
    "sku": "ADB153",
    "email": "shopper@example.com",
    "subscribed": false
  }
}
```

**Response (200) — subscribed:**

```json
{
  "success": true,
  "result": {
    "sku": "ADB153",
    "email": "shopper@example.com",
    "subscribed": true
  }
}
```

---

### Subscribe / Unsubscribe

```
POST /api/stock-notifications/:sku
```

**Auth required:** Yes

**Request body:**

| Field        | Type    | Required | Description                                |
| ------------ | ------- | -------- | ------------------------------------------ |
| `email`      | string  | Yes      | User email address                         |
| `subscribed` | boolean | Yes      | `true` to subscribe, `false` to unsubscribe |

A confirmation email is sent to the user via SendGrid on both subscribe and unsubscribe.

#### Subscribe

**curl:**

```bash
curl -X POST https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/stock-notifications/ADB153 \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9" \
  -d '{
    "email": "shopper@example.com",
    "subscribed": true
  }'
```

**Response (200):**

```json
{
  "success": true,
  "result": {
    "sku": "ADB153",
    "email": "shopper@example.com",
    "subscribed": true
  }
}
```

#### Unsubscribe

**curl:**

```bash
curl -X POST https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/stock-notifications/ADB153 \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9" \
  -d '{
    "email": "shopper@example.com",
    "subscribed": false
  }'
```

**Response (200):**

```json
{
  "success": true,
  "result": {
    "sku": "ADB153",
    "email": "shopper@example.com",
    "subscribed": false
  }
}
```

---

### Send Back-in-Stock Notifications

```
POST /api/stock-notifications/:sku/notify
```

**Auth required:** Yes

Sends a back-in-stock notification email to every subscriber for the given SKU. If the SendGrid daily rate limit is reached, remaining unsent emails are returned in the `pending` array.

**curl:**

```bash
curl -X POST https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/stock-notifications/ADB153/notify \
  -H "Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9"
```

**Response (200) — emails sent successfully:**

```json
{
  "success": true,
  "result": {
    "sku": "ADB153",
    "totalSubscribers": 2,
    "sent": 2,
    "failed": 0,
    "rateLimited": false,
    "results": [
      {
        "email": "shopper@example.com",
        "sent": true
      },
      {
        "email": "buyer@example.com",
        "sent": true
      }
    ],
    "pending": []
  }
}
```

**Response (200) — rate limited mid-batch:**

When SendGrid's daily limit is hit during the batch, emails already attempted are reported in `results`, and remaining emails appear in `pending`:

```json
{
  "success": true,
  "result": {
    "sku": "ADB153",
    "totalSubscribers": 5,
    "sent": 2,
    "failed": 1,
    "rateLimited": true,
    "results": [
      { "email": "user1@example.com", "sent": true },
      { "email": "user2@example.com", "sent": true },
      { "email": "user3@example.com", "sent": false, "error": "Rate limit reached" }
    ],
    "pending": [
      "user4@example.com",
      "user5@example.com"
    ]
  }
}
```

**Response (200) — no subscribers:**

```json
{
  "success": true,
  "result": {
    "sku": "EMPTY-SKU",
    "totalSubscribers": 0,
    "sent": 0,
    "failed": 0,
    "rateLimited": false,
    "results": [],
    "pending": []
  }
}
```

---

## Error Reference

| HTTP Status | Condition                                        | Response Body                                                                 |
| ----------- | ------------------------------------------------ | ----------------------------------------------------------------------------- |
| 200         | Success (all endpoints)                          | `{ "success": true, "result": { ... } }`                                      |
| 400         | Validation error (bad/missing fields)            | `{ "success": false, "result": {}, "errors": [ ... ] }`                       |
| 401         | Missing `Authorization` header                   | `{ "success": false, "error": "Missing Authorization header" }`               |
| 403         | Invalid API key                                  | `{ "success": false, "error": "Invalid API key" }`                            |

---

## Edge Cases

### Unknown SKU returns `subscribed: false` (not 404)

Any SKU can be queried. If no subscriptions exist for it, the response simply shows `subscribed: false`.

```bash
curl "https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/stock-notifications/NONEXISTENT-SKU?email=test@example.com" \
  -H "Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9"
```

```json
{
  "success": true,
  "result": {
    "sku": "NONEXISTENT-SKU",
    "email": "test@example.com",
    "subscribed": false
  }
}
```

### Idempotent subscribe

Subscribing the same email twice does not create duplicates — the second call is a no-op:

```bash
curl -X POST https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/stock-notifications/ADB153 \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9" \
  -d '{"email": "shopper@example.com", "subscribed": true}'
```

```json
{
  "success": true,
  "result": {
    "sku": "ADB153",
    "email": "shopper@example.com",
    "subscribed": true
  }
}
```

### Idempotent unsubscribe

Unsubscribing an email that is not subscribed is also a no-op:

```bash
curl -X POST https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/stock-notifications/ADB153 \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9" \
  -d '{"email": "nobody@example.com", "subscribed": false}'
```

```json
{
  "success": true,
  "result": {
    "sku": "ADB153",
    "email": "nobody@example.com",
    "subscribed": false
  }
}
```

### Missing required fields

```bash
curl -X POST https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/stock-notifications/ADB153 \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9" \
  -d '{}'
```

```json
{
  "success": false,
  "result": {},
  "errors": [
    {
      "code": "invalid_type",
      "expected": "string",
      "received": "undefined",
      "path": ["body", "email"],
      "message": "Required"
    },
    {
      "code": "invalid_type",
      "expected": "boolean",
      "received": "undefined",
      "path": ["body", "subscribed"],
      "message": "Required"
    }
  ]
}
```

### Notify with no subscribers

Triggering notify on a SKU with no subscribers returns an empty report:

```bash
curl -X POST https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/stock-notifications/EMPTY-SKU/notify \
  -H "Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9"
```

```json
{
  "success": true,
  "result": {
    "sku": "EMPTY-SKU",
    "totalSubscribers": 0,
    "sent": 0,
    "failed": 0,
    "rateLimited": false,
    "results": [],
    "pending": []
  }
}
```

### Email case insensitivity

Email addresses are normalized to lowercase. Subscribing with `Shopper@Example.COM` and checking with `shopper@example.com` will correctly match.

### SKU is a free-form path parameter

The SKU can contain any URL-safe characters. Examples: `ADB153`, `SHOE-RED-42`, `electronics/laptop-001`. There is no SKU validation — data is simply keyed by whatever value is passed.
