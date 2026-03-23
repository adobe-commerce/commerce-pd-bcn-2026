# Delivery Estimates — Storefront Integration Requirements

## Project Summary

Integrate delivery date estimates into three surfaces of an Adobe Commerce SaaS storefront (EDS / Commerce Boilerplate). The backend is already deployed as an App Builder action. All work is purely frontend/storefront.

---

## Requirements

### R1 — Product Detail Page (PDP)

- **Surface:** `blocks/product-details/product-details.js`
- **Trigger:** On block render (once)
- **API:** GET `https://3117813-237olivetoad.adobeioruntime.net/api/v1/web/commerce-checkout-starter-kit/get-delivery-estimates` (no query params — always use default destination)
- **Display:** "Get it by [human-readable date]" placed below the Add to Cart button
- **Degradation:** Hide UI silently if `best_estimation` is null or request fails
- **Caching:** sessionStorage with 5-minute TTL keyed by a fixed constant (no destination-based key needed since we always use default)

### R2 — Cart Page

- **Surface:** `blocks/commerce-cart/commerce-cart.js`
- **Trigger:** On `cart/data` event (cart data is available)
- **Data source:** `available_shipping_methods[0].additional_data` (fastest/first method)
- **Display:** Delivery date range:
  - If `estimated_delivery_date` == `safe_delivery_date` → "Get it by [date]"
  - If they differ → "Get it by [date] – [safe date]" (conservative range)
- **Degradation:** Hide UI silently if no shipping methods or no `estimated_delivery_date`

### R3 — Checkout Shipping Step

- **Surface:** `blocks/commerce-checkout/containers.js` → `renderShippingMethods`
- **Trigger:** ShippingMethods container renders; data already present in each method's `additional_data`
- **Data source:** `additional_data` on each shipping method (no API call needed)
- **Display per method:**
  - "Estimated delivery: [date]" next to each shipping method label
  - "Order within Xh Ym" countdown from `cutoff_datetime_utc` if present and in the future
- **Degradation:** Hide estimate for that method if `estimated_delivery_date` is null

### R4 — Shared Utility Module

- **Location:** `scripts/lib/delivery-estimates.js`
- **Functions:**
  - `fetchDeliveryEstimate()` — GET BFF, sessionStorage cache with 5-min TTL
  - `getDeliveryEstimate(additionalData)` — extract fields from `additional_data` array
  - `formatDate(dateString)` — YYYY-MM-DD → human-readable (e.g. "Tue, Mar 24")
  - `formatCountdown(cutoffUtcString)` — ISO UTC → "Order within Xh Ym" (null if expired or absent)

---

## Non-Functional Requirements

- Never block the purchase flow — all delivery estimate rendering is best-effort / fire-and-forget
- No external libraries — vanilla JS only
- `document.createElement()` for all new DOM elements (no innerHTML/template literals for new elements)
- SessionStorage cache key: `delivery_estimate_default`; cache entry stores `{ data, expiresAt }` where `expiresAt = Date.now() + 300_000`
- Date parsing: always `new Date(date + 'T00:00:00')` to avoid UTC offset issues
- `cutoff_datetime_utc` is UTC ISO 8601 — compare against `Date.now()` before rendering countdown

---

## Files to Create / Modify

| File | Action |
|------|--------|
| `scripts/lib/delivery-estimates.js` | **Create** — shared utility |
| `blocks/product-details/product-details.js` | **Modify** — add estimate below Add to Cart |
| `blocks/product-details/product-details.css` | **Modify** — add estimate styles |
| `blocks/commerce-cart/commerce-cart.js` | **Modify** — add estimate from cart shipping methods |
| `blocks/commerce-cart/commerce-cart.css` | **Modify** — add estimate styles |
| `blocks/commerce-checkout/containers.js` | **Modify** — ShippingMethods slot with delivery date + countdown |
| `blocks/commerce-checkout/commerce-checkout.css` | **Modify** — add estimate + countdown styles |

---

## Phase 1: Complete
Date: 2026-03-23

## Phase 2: Architectural Plan Presented
Date: 2026-03-23
Status: Approved

## Phase 2: Complete
User Approved: Yes
Approval Date: 2026-03-23

## Phase 3: Implementation Approach Selected
Approach: Option A (Detailed Implementation Plan)
Selection Date: 2026-03-23

## Phase 4: Implementation Started
Date: 2026-03-23

## Phase 4: Implementation Complete
Date: 2026-03-23
