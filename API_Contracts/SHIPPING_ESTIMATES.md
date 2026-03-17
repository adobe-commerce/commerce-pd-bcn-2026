# Shipping Estimates — API Contract

**Base URL:** `https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev`

**Interactive OpenAPI Docs:** `https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/`

---

## Table of Contents

- [Authentication](#authentication)
- [Common Response Shapes](#common-response-shapes)
- [Shipping Estimates API](#shipping-estimates-api)
  - [Get Shipping Estimates](#get-shipping-estimates)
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
curl -X POST https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/shipping/estimates \
  -H "Content-Type: application/json" \
  -d '{}'
```

```json
{
  "success": false,
  "error": "Missing Authorization header"
}
```

**Invalid key → 403:**

```bash
curl -X POST https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/shipping/estimates \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer wrong-token" \
  -d '{}'
```

```json
{
  "success": false,
  "error": "Invalid API key"
}
```

---

## Common Response Shapes

### Success (200)

```json
{
  "estimates": [ ... ],
  "best_estimation": { ... }
}
```

### Error

```json
{
  "success": false,
  "error": "Human-readable error message"
}
```

### Validation Error (400)

Returned when the request body fails Zod schema validation:

```json
{
  "success": false,
  "result": {},
  "errors": [
    {
      "code": "invalid_type",
      "expected": "string",
      "received": "undefined",
      "path": ["body", "ship_date"],
      "message": "Required"
    }
  ]
}
```

---

## Shipping Estimates API

Returns mock delivery date estimates for the requested carrier and service level combinations. Estimates are generated dynamically — any carrier name and service level string will produce a plausible result.

### How It Works

1. The caller sends origin, destination, a ship date, and lists of carriers and service levels.
2. The API generates one estimate for each `carrier × service_level` combination.
3. Transit days start from a base value derived from the service level name, then are adjusted by three factors:
   - **Route distance**: international routes add +2 days; domestic routes with distant postal codes add +1 day; nearby routes add nothing.
   - **Carrier variation**: different carrier names produce a slight offset (+/−1 day).
   - **Per-call jitter**: a random +/−1 day is applied on each request, so repeated calls return different estimates (simulating a real shipping provider).
4. Delivery dates skip weekends. A `safe_delivery_date` adds a random buffer of 1–2 business days for slower services.
5. Cutoff times are randomized within a speed-appropriate range (faster services have earlier cutoffs).
6. The response includes a `best_estimation` picking the fastest option.

> **Note:** Because estimates include per-call randomness, the same request will return slightly different results each time. The example JSON responses below are representative samples.

---

### Get Shipping Estimates

```
POST /api/shipping/estimates
```

**Auth required:** Yes

**Request body:**

| Field            | Type     | Required | Description                                      |
| ---------------- | -------- | -------- | ------------------------------------------------ |
| `origin`         | object   | Yes      | Origin address                                   |
| `origin.country_code` | string | Yes   | ISO 3166-1 alpha-2 country code (e.g. `"US"`)   |
| `origin.postal_code`  | string | Yes   | Postal / ZIP code (e.g. `"90210"`)               |
| `origin.city`          | string | Yes   | City name (e.g. `"Beverly Hills"`)               |
| `destination`    | object   | Yes      | Destination address                              |
| `destination.country_code` | string | Yes | ISO 3166-1 alpha-2 country code              |
| `destination.postal_code`  | string | Yes | Postal / ZIP code                            |
| `destination.city`          | string | Yes | City name                                   |
| `ship_date`      | string   | Yes      | Ship date in `YYYY-MM-DD` format                 |
| `carriers`       | string[] | Yes      | List of carrier codes (e.g. `["standard", "fedex"]`) |
| `service_levels` | string[] | Yes      | List of service levels (e.g. `["express", "ground"]`) |

**curl:**

```bash
curl -X POST https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/shipping/estimates \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9" \
  -d '{
    "origin": { "country_code": "US", "postal_code": "90210", "city": "Beverly Hills" },
    "destination": { "country_code": "US", "postal_code": "10001", "city": "New York" },
    "ship_date": "2026-03-10",
    "carriers": ["standard", "express"],
    "service_levels": ["standard", "express"]
  }'
```

**Response (200):**

```json
{
  "estimates": [
    {
      "carrier_code": "standard",
      "service_code": "standard_express",
      "delivery_date": "2026-03-12",
      "safe_delivery_date": "2026-03-12",
      "transit_days": 2,
      "cutoff_datetime_utc": "2026-03-10T12:00:00.000Z"
    },
    {
      "carrier_code": "express",
      "service_code": "express_express",
      "delivery_date": "2026-03-12",
      "safe_delivery_date": "2026-03-12",
      "transit_days": 2,
      "cutoff_datetime_utc": "2026-03-10T12:00:00.000Z"
    },
    {
      "carrier_code": "standard",
      "service_code": "standard_standard",
      "delivery_date": "2026-03-17",
      "safe_delivery_date": "2026-03-18",
      "transit_days": 5,
      "cutoff_datetime_utc": "2026-03-10T17:00:00.000Z"
    },
    {
      "carrier_code": "express",
      "service_code": "express_standard",
      "delivery_date": "2026-03-17",
      "safe_delivery_date": "2026-03-18",
      "transit_days": 5,
      "cutoff_datetime_utc": "2026-03-10T17:00:00.000Z"
    }
  ],
  "best_estimation": {
    "carrier_code": "standard",
    "delivery_date": "2026-03-12",
    "transit_days": 2
  }
}
```

### Response Fields

**`estimates[]`:**

| Field                 | Type    | Description                                              |
| --------------------- | ------- | -------------------------------------------------------- |
| `carrier_code`        | string  | The carrier code from the request                        |
| `service_code`        | string  | Derived code: `{carrier}_{service_level}`                |
| `delivery_date`       | string  | Estimated delivery date (`YYYY-MM-DD`)                   |
| `safe_delivery_date`  | string  | Conservative delivery date with buffer (`YYYY-MM-DD`)    |
| `transit_days`        | integer | Number of business-day transit days                      |
| `cutoff_datetime_utc` | string  | Order cutoff time in UTC ISO-8601                        |

**`best_estimation`:**

| Field           | Type    | Description                              |
| --------------- | ------- | ---------------------------------------- |
| `carrier_code`  | string  | Carrier with the fastest delivery        |
| `delivery_date` | string  | Fastest delivery date (`YYYY-MM-DD`)     |
| `transit_days`  | integer | Fewest transit days                      |

### Well-Known Service Levels

These service level names set the **base** transit days. The actual transit time will vary per call due to route distance, carrier offset, and random jitter (typically +/−1–2 days from base).

| Service Level         | Base Transit Days |
| --------------------- | ----------------- |
| `overnight`, `sameday`, `next-day` | 1  |
| `express`, `2day`, `two-day`       | 2  |
| `priority`, `expedited`            | 3  |
| `standard`, `ground`               | 5  |
| `economy`, `freight`               | 7  |

Any other service level string (e.g. `"super-fast"`, `"budget"`) gets a base transit time between 1 and 7 days derived from its name, plus the same per-call variation.

### Cutoff Time Logic

The cutoff time is randomized within a range based on transit speed. Minutes land on :00, :15, :30, or :45.

| Transit Days | Cutoff Range (UTC) |
| ------------ | ------------------ |
| 1            | 08:00 – 11:45      |
| 2            | 10:00 – 13:45      |
| 3            | 13:00 – 16:45      |
| 4+           | 15:00 – 18:45      |

### Safe Delivery Date

- Services with `transit_days <= 2`: `safe_delivery_date` equals `delivery_date` (no buffer).
- Services with `transit_days > 2`: `safe_delivery_date` is 1–2 business days after `delivery_date` (randomly chosen per call).

---

## Error Reference

| HTTP Status | Condition                                | Response Body                                                                 |
| ----------- | ---------------------------------------- | ----------------------------------------------------------------------------- |
| 200         | Success                                  | `{ "estimates": [...], "best_estimation": {...} }`                            |
| 400         | Validation error (bad/missing fields)    | `{ "success": false, "result": {}, "errors": [ ... ] }`                      |
| 400         | Invalid `ship_date` format               | `{ "success": false, "error": "Invalid ship_date format. Expected YYYY-MM-DD" }` |
| 401         | Missing `Authorization` header           | `{ "success": false, "error": "Missing Authorization header" }`              |
| 403         | Invalid API key                          | `{ "success": false, "error": "Invalid API key" }`                           |
| 503         | Simulated downtime (`X-Simulate-Error: 503` header) | `{ "success": false, "error": "Service temporarily unavailable" }` |

---

## Edge Cases

### Empty carriers or service_levels arrays

If either `carriers` or `service_levels` is an empty array, no estimates are generated:

```bash
curl -X POST https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/shipping/estimates \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9" \
  -d '{
    "origin": { "country_code": "US", "postal_code": "90210", "city": "Beverly Hills" },
    "destination": { "country_code": "US", "postal_code": "10001", "city": "New York" },
    "ship_date": "2026-03-10",
    "carriers": [],
    "service_levels": ["express"]
  }'
```

```json
{
  "estimates": [],
  "best_estimation": null
}
```

### Arbitrary carrier and service level names

Any strings are accepted. Unknown service levels get a base transit time derived from the name, plus the usual per-call variation:

```bash
curl -X POST https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/shipping/estimates \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9" \
  -d '{
    "origin": { "country_code": "DE", "postal_code": "10115", "city": "Berlin" },
    "destination": { "country_code": "FR", "postal_code": "75001", "city": "Paris" },
    "ship_date": "2026-03-10",
    "carriers": ["dhl"],
    "service_levels": ["super-fast"]
  }'
```

```json
{
  "estimates": [
    {
      "carrier_code": "dhl",
      "service_code": "dhl_super-fast",
      "delivery_date": "2026-03-17",
      "safe_delivery_date": "2026-03-18",
      "transit_days": 5,
      "cutoff_datetime_utc": "2026-03-10T17:00:00.000Z"
    }
  ],
  "best_estimation": {
    "carrier_code": "dhl",
    "delivery_date": "2026-03-17",
    "transit_days": 5
  }
}
```

### Weekend-skipping delivery dates

Delivery dates automatically skip weekends. If `ship_date` is a Friday and `transit_days` is 2, delivery lands on Tuesday (skipping Saturday and Sunday).

### Invalid ship_date format

```bash
curl -X POST https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/shipping/estimates \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9" \
  -d '{
    "origin": { "country_code": "US", "postal_code": "90210", "city": "Beverly Hills" },
    "destination": { "country_code": "US", "postal_code": "10001", "city": "New York" },
    "ship_date": "March 10, 2026",
    "carriers": ["standard"],
    "service_levels": ["ground"]
  }'
```

```json
{
  "success": false,
  "error": "Invalid ship_date format. Expected YYYY-MM-DD"
}
```

### Simulating 503 downtime

Send the `X-Simulate-Error: 503` header to trigger a service unavailable response:

```bash
curl -X POST https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/shipping/estimates \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9" \
  -H "X-Simulate-Error: 503" \
  -d '{
    "origin": { "country_code": "US", "postal_code": "90210", "city": "Beverly Hills" },
    "destination": { "country_code": "US", "postal_code": "10001", "city": "New York" },
    "ship_date": "2026-03-10",
    "carriers": ["standard"],
    "service_levels": ["ground"]
  }'
```

```json
{
  "success": false,
  "error": "Service temporarily unavailable"
}
```

### Missing required fields

```bash
curl -X POST https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/shipping/estimates \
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
      "expected": "object",
      "received": "undefined",
      "path": ["body", "origin"],
      "message": "Required"
    },
    {
      "code": "invalid_type",
      "expected": "object",
      "received": "undefined",
      "path": ["body", "destination"],
      "message": "Required"
    },
    {
      "code": "invalid_type",
      "expected": "string",
      "received": "undefined",
      "path": ["body", "ship_date"],
      "message": "Required"
    },
    {
      "code": "invalid_type",
      "expected": "array",
      "received": "undefined",
      "path": ["body", "carriers"],
      "message": "Required"
    },
    {
      "code": "invalid_type",
      "expected": "array",
      "received": "undefined",
      "path": ["body", "service_levels"],
      "message": "Required"
    }
  ]
}
```
