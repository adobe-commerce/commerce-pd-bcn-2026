# Storefront API Spec: Delivery Estimates

**Backend:** Adobe App Builder (Adobe I/O Runtime)
**Version:** 1.0 — 2026-03-22
**Audience:** Storefront team

---

## Overview

The backend provides delivery estimate data in two ways:

| Surface | Mechanism | What to display |
|---------|-----------|-----------------|
| **Product Detail Page (PDP)** | REST call to `get-delivery-estimates` public endpoint | Best (fastest) estimate — one line |
| **Checkout — shipping step** | `additional_data` fields on each shipping method | Per-method estimated delivery date |

Both surfaces share the same underlying data. The PDP uses a direct API call; the checkout reads data already embedded in the shipping method list returned by Commerce.

---

## 1. PDP — `get-delivery-estimates` Endpoint

### Endpoint

```
GET https://3117813-237olivetoad.adobeioruntime.net/api/v1/web/commerce-checkout-starter-kit/get-delivery-estimates
```

### Authentication

None. Publicly callable from the browser.

### CORS

`Access-Control-Allow-Origin: *` — no preflight needed.

### Query Parameters

All optional. When omitted, the backend uses its configured default destination (a representative region).

| Parameter | Type | Description |
|-----------|------|-------------|
| `country_code` | string | ISO 3166-1 alpha-2 (e.g. `"US"`) |
| `postal_code` | string | Destination ZIP / postal code (e.g. `"10001"`) |
| `city` | string | Destination city (e.g. `"New York"`) |

> Provide all three or none. Partial destination falls back to the default.

### Response — HTTP 200

```json
{
  "best_estimation": {
    "carrier_code": "Fedex",
    "delivery_date": "2026-03-24",
    "transit_days": 2
  }
}
```

`best_estimation` is `null` when no estimates are available (API degraded or no carriers configured):

```json
{ "best_estimation": null }
```

### Response Fields

| Field | Type | Description |
|-------|------|-------------|
| `best_estimation.carrier_code` | string | Carrier code (e.g. `"Fedex"`, `"DPS"`) |
| `best_estimation.delivery_date` | string | Estimated delivery date `YYYY-MM-DD` |
| `best_estimation.transit_days` | integer | Transit days (business days) |

### Error Responses

| Status | Body | Meaning |
|--------|------|---------|
| 400 | `{ "best_estimation": null, "error": "Destination is required..." }` | Partial destination params |
| 503 | `{ "best_estimation": null, "error": "Service temporarily unavailable" }` | Upstream API down |
| 500 | `{ "best_estimation": null, "error": "Service configuration error" }` | Backend misconfiguration |

### JavaScript Example

```js
// PDP — default destination (no customer address known)
const res = await fetch(
  "https://3117813-237olivetoad.adobeioruntime.net/api/v1/web/commerce-checkout-starter-kit/get-delivery-estimates"
);
const { best_estimation } = await res.json();

if (best_estimation) {
  // e.g. render: "Estimated delivery: Tue Mar 24"
  const date = new Date(best_estimation.delivery_date + "T00:00:00");
  console.log(`Estimated delivery: ${date.toDateString()}`);
}
```

```js
// PDP — with customer zip (e.g. from a "Check delivery" input)
const params = new URLSearchParams({
  country_code: "US",
  postal_code: "10001",
  city: "New York",
});
const res = await fetch(
  `https://3117813-237olivetoad.adobeioruntime.net/api/v1/web/commerce-checkout-starter-kit/get-delivery-estimates?${params}`
);
const { best_estimation } = await res.json();
```

### UX Guidance

- Show `best_estimation.delivery_date` formatted as a human-readable date.
- If `best_estimation` is `null`, hide the estimate rather than showing an error.
- Estimates vary by ±1 day by design (live estimation service). Do not cache longer than 5 minutes.
- `transit_days` is in business days (weekends excluded).

---

## 2. Checkout — Delivery Estimates in Shipping Method `additional_data`

### How it works

When Commerce calls the shipping webhook, the backend enriches each shipping method with delivery estimate fields in the `additional_data` array. The Commerce storefront APIs and drop-ins expose this data alongside the method's carrier, title, and price.

### `additional_data` key-value pairs

Each shipping method in the Commerce cart/checkout response includes an `additional_data` array. Look for these keys:

| Key | Type | Description |
|-----|------|-------------|
| `estimated_delivery_date` | string \| null | Estimated delivery date `YYYY-MM-DD`. `null` if estimates unavailable (degraded mode). |
| `estimated_transit_days` | string | Transit days as a string (e.g. `"2"`). Parse with `parseInt`. |
| `safe_delivery_date` | string \| null | Conservative delivery date with 1–2 day buffer. For services with ≤2 transit days this equals `estimated_delivery_date`. |
| `cutoff_datetime_utc` | string \| null | Order cutoff time in ISO 8601 UTC (e.g. `"2026-03-22T13:00:00.000Z"`). Order before this time to receive the estimate. |

### Accessing `additional_data` from Commerce APIs

`additional_data` is returned by the GraphQL `cart` query on each `available_shipping_methods` entry (and on the selected method). Example fragment:

```graphql
availableShippingMethods {
  carrier_code
  method_code
  carrier_title
  method_title
  amount { value currency }
  additional_data {
    key
    value
  }
}
```

### Helper: extract estimate fields from `additional_data`

```js
function getDeliveryEstimate(additionalData = []) {
  const get = (key) => additionalData.find((d) => d.key === key)?.value ?? null;
  return {
    deliveryDate: get("estimated_delivery_date"),
    transitDays: get("estimated_transit_days")
      ? parseInt(get("estimated_transit_days"), 10)
      : null,
    safeDeliveryDate: get("safe_delivery_date"),
    cutoffDatetimeUtc: get("cutoff_datetime_utc"),
  };
}

// Usage
const estimate = getDeliveryEstimate(shippingMethod.additional_data);
if (estimate.deliveryDate) {
  const date = new Date(estimate.deliveryDate + "T00:00:00");
  // render: "Estimated delivery: Tue Mar 24"
}
```

### Shipping Method Data Shape (full example)

```json
{
  "carrier_code": "Fedex",
  "method_code": "fedex_express",
  "carrier_title": "Fedex Service",
  "method_title": "Fedex Express",
  "amount": { "value": 0, "currency": "USD" },
  "additional_data": [
    { "key": "estimated_delivery_date",  "value": "2026-03-24" },
    { "key": "estimated_transit_days",   "value": "2" },
    { "key": "safe_delivery_date",       "value": "2026-03-24" },
    { "key": "cutoff_datetime_utc",      "value": "2026-03-22T13:00:00.000Z" }
  ]
}
```

### UX Guidance

- Display `estimated_delivery_date` next to each shipping method option.
- If `estimated_delivery_date` is `null`, hide the estimate for that method (graceful degradation).
- Optionally show `cutoff_datetime_utc` as a countdown: "Order within 3h 20m to receive by Tue Mar 24".
- `safe_delivery_date` can be shown as an alternate conservative message for slower services.

---

## 3. Carrier Codes Reference

The backend currently serves these carrier codes:

| `carrier_code` | Display Name |
|----------------|--------------|
| `DPS` | Demo Postal Service |
| `Fedex` | Fedex Service |

Carrier codes can be used to map to carrier logos or brand colours on the storefront.

---

## 4. Date Formatting Notes

- All dates are `YYYY-MM-DD` strings in local time (no timezone offset).
- Parse as `new Date(date + "T00:00:00")` to avoid UTC offset surprises.
- Delivery dates always skip weekends (Saturday and Sunday are never returned).
- `cutoff_datetime_utc` is UTC ISO 8601 — convert to local time for display.
