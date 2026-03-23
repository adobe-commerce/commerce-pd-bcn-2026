# API Spec: Delivery Estimates — `get-delivery-estimates`

**For:** Storefront Team
**Backend:** Adobe App Builder (Adobe I/O Runtime)
**Version:** 1.0 — 2026-03-22

---

## Overview

`get-delivery-estimates` is a **public, unauthenticated** App Builder web action that returns the fastest available delivery estimate for a given destination. It is intended for:

- **Product Detail Page (PDP):** Display a "Estimated delivery by…" message before the customer reaches checkout.
- **Checkout estimate refresh:** Re-fetch estimates after the customer enters a shipping address.

The action calls an internal Shipping Estimates API and returns only the `best_estimation` (fastest carrier + date). No API keys or internal credentials are exposed in the response.

---

## Endpoint

```
GET https://<app_builder_host>/api/v1/web/commerce-checkout-starter-kit/get-delivery-estimates
```

> The exact host is available after deployment from the `aio app deploy` output or from the Adobe Developer Console under **Runtime → Actions**.

### Method

`GET` (query string parameters)

### Authentication

None. The endpoint is publicly callable from a browser without any token.

### CORS

The response includes `Access-Control-Allow-Origin: *`. No preflight request is required for simple GET calls.

---

## Request

### Query Parameters

All parameters are **optional**. When omitted, the action uses the default destination configured by the backend team (a representative warehouse destination).

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `country_code` | string | No | ISO 3166-1 alpha-2 destination country code (e.g. `"US"`, `"CA"`) |
| `postal_code` | string | No | Destination postal / ZIP code (e.g. `"10001"`) |
| `city` | string | No | Destination city name (e.g. `"New York"`) |

> **Note:** `country_code`, `postal_code`, and `city` must all be provided together for the destination override to take effect. If any are missing the backend falls back to the configured default destination.

### Example Requests

**Default destination (PDP, no customer address):**
```
GET /api/v1/web/commerce-checkout-starter-kit/get-delivery-estimates
```

**Customer-specific destination (checkout refresh):**
```
GET /api/v1/web/commerce-checkout-starter-kit/get-delivery-estimates?country_code=US&postal_code=10001&city=New+York
```

---

## Response

### Success — HTTP 200

```json
{
  "best_estimation": {
    "carrier_code": "Fedex",
    "delivery_date": "2026-03-24",
    "transit_days": 2
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `best_estimation` | object \| null | Fastest available estimate, or `null` if no estimates were returned |
| `best_estimation.carrier_code` | string | Carrier code (e.g. `"Fedex"`, `"DPS"`) |
| `best_estimation.delivery_date` | string | Estimated delivery date in `YYYY-MM-DD` format |
| `best_estimation.transit_days` | integer | Number of business-day transit days |

**No estimates available (empty carrier config or API returned no results):**
```json
{
  "best_estimation": null
}
```

### Error — HTTP 400 (bad destination)

Returned when only some destination parameters are provided and the default destination is also not configured.

```json
{
  "best_estimation": null,
  "error": "Destination is required (country_code, postal_code, city)"
}
```

### Error — HTTP 503 (upstream unavailable)

Returned when the internal Shipping Estimates API is temporarily unavailable.

```json
{
  "best_estimation": null,
  "error": "Service temporarily unavailable"
}
```

### Error — HTTP 500 (configuration / internal)

```json
{
  "best_estimation": null,
  "error": "Service configuration error"
}
```

---

## Response Headers

| Header | Value |
|--------|-------|
| `Content-Type` | `application/json` |
| `Access-Control-Allow-Origin` | `*` |

---

## Examples

### JavaScript (fetch)

```js
// PDP — default destination
const res = await fetch(
  "https://<host>/api/v1/web/commerce-checkout-starter-kit/get-delivery-estimates"
);
const { best_estimation } = await res.json();

if (best_estimation) {
  console.log(`Estimated delivery: ${best_estimation.delivery_date}`);
  // e.g. "Estimated delivery: 2026-03-24"
}
```

```js
// Checkout refresh — customer has entered a shipping address
const params = new URLSearchParams({
  country_code: "US",
  postal_code: "10001",
  city: "New York",
});

const res = await fetch(
  `https://<host>/api/v1/web/commerce-checkout-starter-kit/get-delivery-estimates?${params}`
);
const { best_estimation } = await res.json();
```

### curl

```bash
# Default destination
curl "https://<host>/api/v1/web/commerce-checkout-starter-kit/get-delivery-estimates"

# Customer destination
curl "https://<host>/api/v1/web/commerce-checkout-starter-kit/get-delivery-estimates?country_code=US&postal_code=10001&city=New%20York"
```

---

## Notes for the Storefront Team

- **Delivery dates skip weekends.** `delivery_date` is always a business day.
- **Estimates include per-call variance** of ±1 day by design (the upstream API is a live estimation service). Do not cache aggressively — a TTL of 1–5 minutes is reasonable.
- **`best_estimation` can be `null`** if the upstream service is down or no carriers are configured. Handle this gracefully (e.g. hide the estimate rather than showing an error).
- The `carrier_code` value corresponds to the carrier codes defined in `shipping-carriers.yaml` on the backend (`"DPS"`, `"Fedex"`, etc.). You may map these to display names on the storefront side if needed.
- The endpoint does not paginate. It always returns a single `best_estimation` object.
