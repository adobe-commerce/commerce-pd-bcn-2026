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
| **Webhook Method** | To be confirmed in Phase 2 with Adobe documentation |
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
- [ ] Phase 2: Architectural Plan Presented
- [ ] Phase 3: Implementation Approach Selected
- [ ] Phase 4: Implementation Complete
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

## Change Log

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-03-22 | Product Manager | Initial requirements |
