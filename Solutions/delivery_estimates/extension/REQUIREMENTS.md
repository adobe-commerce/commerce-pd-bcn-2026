# Extension Requirements: Delivery Estimates

<!--
  This document follows the REQUIREMENTS.md schema for the Checkout Starter Kit.
  Schema: .claude/references/requirements.schema.json
  All sections map to schema properties for consistent parsing by AI agents.
-->

## Document Control

| Field | Value |
|-------|-------|
| **Extension Name** | Delivery Estimates |
| **Version** | 1.0 |
| **Status** | in-development |
| **Last Updated** | 2026-03-22 |
| **Product Manager** | — |
| **Stakeholders** | Storefront Team |

---

## Executive Summary

### Business Objective

Display estimated delivery dates alongside shipping method options at checkout so shoppers can make informed shipping choices. Surface the same best-estimate delivery information on the Product Detail Page (PDP) before a shopper reaches checkout.

### Problem Statement

Shoppers currently see shipping method names and prices but have no visibility into estimated delivery dates. This creates uncertainty that can reduce conversion and increase support inquiries.

### Proposed Solution

An App Builder extension using the Checkout Starter Kit shipping domain:

1. **`shipping-methods` webhook action** — called by Adobe Commerce at checkout; fetches delivery estimates from an external Shipping Estimates API and returns them alongside standard shipping method data as an additional field.
2. **`get-delivery-estimates` public web action** — a dedicated, unauthenticated endpoint called directly by the storefront for PDP delivery previews and checkout estimate refreshes.

Both actions call the same external Shipping Estimates API. An `API_SPEC.md` will document the public endpoint for the storefront team.

### Priority

**Level**: High

### Success Criteria

1. Checkout shipping step returns estimates in a separate `estimated_delivery` field for each method.
2. PDP endpoint returns the best (fastest) delivery estimate.
3. Dual security (OAuth + signature verification) enabled on the webhook action.
4. Public action is unauthenticated and callable from the browser.
5. API_SPEC.md produced and handed off to the storefront team.

---

## Technical Context

| Aspect | Value |
|--------|-------|
| **Platform** | SaaS |
| **Application Type** | Headless |
| **Starter Kit** | Checkout Starter Kit |

### Constraints

- SaaS: IMS mandatory for Commerce API calls; out-of-process only.
- Webhook action must complete within Commerce webhook timeout.
- API key for Shipping Estimates API must be stored as an environment secret; never exposed client-side.
- Public `get-delivery-estimates` action must not forward the Shipping Estimates API key to the browser.

---

## Checkout / Webhook Context

| Aspect | Value |
|--------|-------|
| **Target Domain** | Shipping |
| **Trigger** | Commerce requests shipping rates during checkout (shipping step) |
| **Webhook Method** | `plugin.out_of_process_shipping_methods.api.shipping_rate_repository.get_rates` (SaaS) |
| **Webhook Type** | `after` |
| **Response Format** | JSON operations array |

---

## External Integrations

### Shipping Estimates API

| Field | Value |
|-------|-------|
| **Name** | Shipping Estimates API |
| **Type** | Custom (shipping) |
| **Purpose** | Provides estimated delivery dates and transit days for carrier × service level combinations |
| **Base URL** | `https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev` |
| **Endpoint** | `POST /api/shipping/estimates` |
| **Auth** | Bearer token (`pdw-bcn-2026-rr-a8f3e1b9`) — store as `SHIPPING_ESTIMATES_API_KEY` env secret |
| **Documentation** | `docs/SHIPPING_ESTIMATES.md` |

**Request shape summary:**

```json
{
  "origin":      { "country_code": "US", "postal_code": "90210", "city": "Beverly Hills" },
  "destination": { "country_code": "US", "postal_code": "10001", "city": "New York" },
  "ship_date":   "YYYY-MM-DD",
  "carriers":    ["DPS", "Fedex"],
  "service_levels": ["standard", "express"]
}
```

**Response shape summary:**

```json
{
  "estimates": [
    {
      "carrier_code": "DPS",
      "service_code": "DPS_standard",
      "delivery_date": "YYYY-MM-DD",
      "safe_delivery_date": "YYYY-MM-DD",
      "transit_days": 5,
      "cutoff_datetime_utc": "YYYY-MM-DDTHH:MM:00.000Z"
    }
  ],
  "best_estimation": {
    "carrier_code": "Fedex",
    "delivery_date": "YYYY-MM-DD",
    "transit_days": 2
  }
}
```

---

## Functional Requirements

### FR-1: Shipping Method Estimates at Checkout

**Description**: The `shipping-methods` webhook action calls the Shipping Estimates API using the destination address from the Commerce webhook payload, and returns each shipping method with an `estimated_delivery` field alongside the standard rate data.

**User Story**: As a shopper, I want to see an estimated delivery date next to each shipping option at checkout so I can choose the right service level for my needs.

**Webhook Trigger**: Domain `shipping`, response format: JSON operations array.

**Business Logic**:
- Extract destination address (country code, postal code, city) from the webhook payload.
- Use origin address from environment variables (`SHIPPING_ORIGIN_COUNTRY_CODE`, `SHIPPING_ORIGIN_POSTAL_CODE`, `SHIPPING_ORIGIN_CITY`).
- Use today's date (UTC) as `ship_date`.
- Derive carriers and service levels from `shipping-carriers.yaml` configuration (carrier codes and associated service levels).
- Call `POST /api/shipping/estimates` on the external API.
- Map each estimate back to its carrier/service entry and include it as an `estimated_delivery` field in the operations array value.
- If the external API fails or times out, return shipping methods without estimates (graceful degradation).

**Acceptance Criteria**:
- [ ] Given a valid cart with a shipping address, when the webhook fires, the response contains an operations array where each entry includes `carrier_code`, `method`, `method_title`, `price`, and `estimated_delivery`.
- [ ] The `estimated_delivery` field contains at minimum `delivery_date` (YYYY-MM-DD) and `transit_days`.
- [ ] Webhook signature verification is enforced.
- [ ] If the external API returns an error, the action returns shipping methods with `estimated_delivery: null` rather than failing the webhook.

**Priority**: must-have

---

### FR-2: Public Delivery Estimate Endpoint (PDP + Storefront)

**Description**: A dedicated, public (unauthenticated) App Builder web action (`get-delivery-estimates`) that the storefront can call to retrieve the best delivery estimate. Used on the PDP and for any storefront-side estimate refresh.

**User Story**: As a shopper browsing a product page, I want to see the fastest estimated delivery date before I add to cart and reach checkout.

**Business Logic**:
- Accept an optional `destination` query parameter (object with `country_code`, `postal_code`, `city`) or request body field. If not provided, fall back to the configured default destination from environment variables (`DEFAULT_DESTINATION_COUNTRY_CODE`, `DEFAULT_DESTINATION_POSTAL_CODE`, `DEFAULT_DESTINATION_CITY`).
- Use today's date (UTC) as `ship_date`.
- Use origin from environment variables.
- Use all active carriers and their service levels from the configuration.
- Call `POST /api/shipping/estimates` on the external API.
- Return only `best_estimation` from the API response (fastest carrier/date/transit_days).
- The action is `require-adobe-auth: false` and does not expose the Shipping Estimates API key to the caller.

**Acceptance Criteria**:
- [ ] Given a GET or POST request (with or without a destination), the action returns `{ best_estimation: { carrier_code, delivery_date, transit_days } }`.
- [ ] When no destination is provided, the default destination from env vars is used.
- [ ] The action is publicly callable from a browser without authentication.
- [ ] The Shipping Estimates API key is never included in the response.
- [ ] An `API_SPEC.md` document is produced describing this endpoint for storefront team handoff.

**Priority**: must-have

---

### FR-3: API Spec for Storefront Handoff

**Description**: Produce `API_SPEC.md` documenting the `get-delivery-estimates` public endpoint — request/response shape, query parameters, error responses, and example calls — so the storefront team can integrate independently.

**Acceptance Criteria**:
- [ ] `API_SPEC.md` documents the endpoint URL pattern, HTTP method, optional `destination` parameter, and response shape.
- [ ] Includes example request and response (with and without destination override).
- [ ] Documents error responses (external API failure, invalid input).

**Priority**: must-have

---

## Business Rules

### BR-1: Carrier and Service Level Configuration

Carriers and their service levels are defined in `shipping-carriers.yaml`. The `get-delivery-estimates` action and `shipping-methods` webhook action both derive carrier codes and service levels from this file — they must stay in sync. Changes to carrier configuration automatically apply to both actions.

### BR-2: Graceful Degradation

If the Shipping Estimates API is unavailable (timeout, 503, or network error), the `shipping-methods` webhook must still return valid shipping methods to Commerce. Returning an error from the webhook would block checkout. `estimated_delivery` is set to `null` in degraded mode.

### BR-3: Ship Date

Both actions use the current UTC date as `ship_date`. No historical or future ship dates are accepted from callers.

### BR-4: Origin Is Fixed

The fulfillment origin address is configured via environment variables and is not overridable per-request.

### BR-5: Required vs Optional Webhook

Because the `shipping-methods` webhook may return an empty methods array (e.g., if the carrier API fails and no fallback is defined), the webhook should be configured as **Optional** in Commerce Admin. This ensures Commerce falls back to native shipping methods rather than showing shoppers an error.

---

## Environment Variables

| Variable | Purpose | Where Used |
|----------|---------|-----------|
| `SHIPPING_ESTIMATES_API_KEY` | Bearer token for external Shipping Estimates API | Both actions |
| `SHIPPING_ORIGIN_COUNTRY_CODE` | Origin country code (ISO 3166-1 alpha-2) | Both actions |
| `SHIPPING_ORIGIN_POSTAL_CODE` | Origin postal/ZIP code | Both actions |
| `SHIPPING_ORIGIN_CITY` | Origin city name | Both actions |
| `DEFAULT_DESTINATION_COUNTRY_CODE` | Default destination country (PDP fallback) | `get-delivery-estimates` |
| `DEFAULT_DESTINATION_POSTAL_CODE` | Default destination postal code (PDP fallback) | `get-delivery-estimates` |
| `DEFAULT_DESTINATION_CITY` | Default destination city (PDP fallback) | `get-delivery-estimates` |
| `COMMERCE_WEBHOOKS_PUBLIC_KEY` | Webhook signature verification (existing) | `shipping-methods` |

---

## Acceptance Criteria (Master Checklist)

### Phase Markers

- [x] Phase 1: Complete ✅
- [x] Phase 2: Architectural Plan Presented ✅
- [x] Phase 3: Implementation Approach Selected: Option A ✅
- [x] Phase 4: Implementation Complete ✅
- [ ] Phase 5: Complete ✅ (or Cleanup Declined)

### Functional

- [ ] Checkout shipping step returns `estimated_delivery` field per method.
- [ ] `get-delivery-estimates` returns `best_estimation` for PDP.
- [ ] Graceful degradation when external API is unavailable.
- [ ] Public endpoint is callable without authentication.
- [ ] `API_SPEC.md` produced and reviewed by storefront team.

### Technical

- [ ] Webhook signature verification enabled on `shipping-methods`.
- [ ] `require-adobe-auth: false` on `get-delivery-estimates`.
- [ ] `SHIPPING_ESTIMATES_API_KEY` stored as env secret; not in response payloads.
- [ ] `shipping-methods` configured as **Optional** in Commerce Admin.
- [ ] Dual security (OAuth + signature) on webhook action.
- [ ] Phase 5 scaffolding cleanup complete before deployment.

---

---

## Architecture (Phase 2)

### Webhook Validation Table

All REQUIRED fields (⭐) verified against Adobe documentation before Phase 3.

| Field | Action 1: shipping-methods | Action 2: get-delivery-estimates |
|-------|---------------------------|----------------------------------|
| **Target Domain** ⭐ | shipping | — (not a webhook) |
| **Action File** | `actions/shipping-methods/index.js` | `actions/get-delivery-estimates/index.js` |
| **Webhook Method Name** ⭐ | `plugin.out_of_process_shipping_methods.api.shipping_rate_repository.get_rates` | N/A |
| **Webhook Type** ⭐ | `after` | N/A |
| **Response Format** | JSON operations array | JSON `{ best_estimation }` |
| **Required (Admin)** | **Optional** | N/A |
| **Logging Headers** | `x-ow-extra-logging: on` | `x-ow-extra-logging: on` |
| **Documentation Source** ⭐ | MCP `src/pages/starter-kit/checkout/shipping-use-cases.md`; `help/cloud-service/tutorials/shipping-method-extension.md` | N/A |

> **SaaS naming note:** The SaaS method name omits `magento` compared to PaaS (`plugin.magento.out_of_process_shipping_methods...`). Confirmed in Adobe docs: "SaaS webhooks have slightly different naming conventions."
>
> **Documentation sources:**
> - https://developer.adobe.com/commerce/extensibility/starter-kit/checkout/shipping-use-cases/
> - https://experienceleague.adobe.com/en/docs/commerce/cloud-service/tutorials/shipping-method-extension

---

### Webhook Configuration Summary (Commerce Admin — SaaS)

Configure in **Stores > Configuration > Adobe Services > Commerce Webhooks**:

```yaml
Hook Settings:
  Webhook Method: plugin.out_of_process_shipping_methods.api.shipping_rate_repository.get_rates
  Webhook Type:   after
  Batch Name:     delivery_estimates
  Hook Name:      add_shipping_rates_with_estimates
  URL:            https://<app_builder>.runtime.adobe.io/api/v1/web/commerce-checkout-starter-kit/shipping-methods
  Active:         Yes
  Required:       Optional   # BR-5: allows Commerce to fall back to native methods if estimates fail
  Method:         POST

Hook Fields:
  Name: rateRequest
  Source: rateRequest
  Active: Yes
```

Enable webhook signature generation: **Stores > Configuration > Adobe Services > Commerce Webhooks > Enable Webhook Signing: Yes**

For debug logging: add header `x-ow-extra-logging: on` (Stores > Configuration > Adobe Services > Adobe I/O Events > Commerce Webhooks).

---

### Dual Security Model

| Layer | Mechanism | Config |
|-------|-----------|--------|
| **OAuth** | Adobe IMS authenticates who can call the action URL | `require-adobe-auth: false` on shipping-methods (webhook); Commerce calls it as a trusted backend service |
| **Signature Verification** | Commerce signs the webhook payload; action verifies using `COMMERCE_WEBHOOKS_PUBLIC_KEY` | `webhookVerify(params)` in action code |
| **Public Action** | `get-delivery-estimates` is intentionally unauthenticated (browser-callable); API key is never exposed in response | `require-adobe-auth: false`, no key in response body |

> **Note on `require-adobe-auth` for the webhook:** The `shipping-methods` webhook is called by Commerce (server-to-server). Setting `require-adobe-auth: false` is the standard Checkout Starter Kit pattern for webhook actions — OAuth protection is replaced by signature verification. Source: `app.config.yaml` scaffold and `src/pages/starter-kit/checkout/shipping-use-cases.md`.

---

### Component Architecture

#### Action 1: `shipping-methods` (webhook, existing scaffold enhanced)

**Flow:**
1. `webhookVerify(params)` — reject if signature invalid
2. Decode body: `JSON.parse(atob(params.__ow_body))` → `rateRequest`
3. Extract `dest_country_id`, `dest_postcode`, `dest_city` from `rateRequest`
4. Build origin from env vars; build `ship_date` = today UTC
5. Read carriers + service_levels from `shipping-carriers.yaml` at deploy time (injected via env/params)
6. `POST /api/shipping/estimates` → get `estimates[]`
7. Map each estimate to its carrier entry; build operations array with `estimated_delivery` field
8. On external API error: return operations array with `estimated_delivery: null` (graceful degradation)

**Response operation shape:**
```json
{
  "op": "add",
  "path": "result",
  "value": {
    "carrier_code": "DPS",
    "method": "dps_standard",
    "method_title": "Demo Postal Service Standard",
    "price": 0,
    "cost": 0,
    "additional_data": [
      { "key": "estimated_delivery_date",  "value": "2026-03-27" },
      { "key": "estimated_transit_days",   "value": "5" },
      { "key": "safe_delivery_date",       "value": "2026-03-29" },
      { "key": "cutoff_datetime_utc",      "value": "2026-03-22T17:00:00.000Z" }
    ]
  }
}
```

> **Delivery estimates in `additional_data`:** The shipping operations array `value` supports `additional_data` as a key-value array (confirmed in existing `actions/shipping-methods/index.js` scaffold). This is how the storefront retrieves estimate data from the webhook response alongside carrier/method/price.

#### Action 2: `get-delivery-estimates` (new public web action)

**Flow:**
1. Parse optional `destination` from query string or request body (JSON)
2. Fall back to `DEFAULT_DESTINATION_*` env vars if not provided
3. Build origin from env vars; build `ship_date` = today UTC
4. Read carriers + service_levels from configuration
5. `POST /api/shipping/estimates` → get `best_estimation`
6. Return `{ best_estimation: { carrier_code, delivery_date, transit_days } }`
7. On external API error: return `{ best_estimation: null, error: "Service unavailable" }` with HTTP 503

**HTTP interface:** `GET` or `POST`. Destination as query params (`?country_code=US&postal_code=10001&city=New+York`) or JSON body.

---

### Configuration Impact

| File | Change | Details |
|------|--------|---------|
| `app.config.yaml` | Add action | `get-delivery-estimates` with `require-adobe-auth: false`, `web: 'yes'`, new env var inputs |
| `app.config.yaml` | Update action | `shipping-methods` inputs: add `SHIPPING_ESTIMATES_API_KEY`, `SHIPPING_ORIGIN_*` |
| `shipping-carriers.yaml` | Add field | Add `service_levels: [...]` to each carrier entry |
| `.env` / `env.dist` | Add vars | `SHIPPING_ESTIMATES_API_KEY`, `SHIPPING_ORIGIN_*`, `DEFAULT_DESTINATION_*` |

**Implementation order (Phase 4):** `app.config.yaml` → `shipping-carriers.yaml` → `.env` → run `create-shipping-carriers.js` → action code.

---

### Architectural Decisions

| ID | Decision | Rationale |
|----|----------|-----------|
| AD-1 | Service levels stored per-carrier in `shipping-carriers.yaml` | User requirement: "configurable via shipping-carriers.yaml". Keeps all carrier config in one file; both actions read from it. |
| AD-2 | Delivery estimates in `additional_data` key-value array | Native mechanism in shipping operations array; no schema changes to Commerce required. Storefront reads by key. |
| AD-3 | `get-delivery-estimates` is a separate public action (not part of the webhook) | PDP has no cart/address context; a dedicated endpoint decouples PDP from checkout flow and allows unauthenticated browser calls. |
| AD-4 | Graceful degradation: return methods without estimates on API failure | Commerce webhook timeout would block checkout if the action returned an error. Optional + degradation ensures uninterrupted checkout. |
| AD-5 | No caching layer | External API includes per-call jitter by design; caching would produce stale/identical estimates. TTL caching would be misleading. |
| AD-6 | `dest_city` from `rateRequest` with fallback | `rateRequest` payload contains shipping address fields including city; fallback to `SHIPPING_ORIGIN_CITY` if absent. |

---

## Change Log

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-03-22 | Product Manager | Initial requirements |
| 1.1 | 2026-03-22 | Architect | Phase 2: Webhook Validation Table, architecture, component design |
