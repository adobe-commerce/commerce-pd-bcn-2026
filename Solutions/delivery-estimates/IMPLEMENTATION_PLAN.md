# Implementation Plan: Delivery Estimates

**Requirements source:** REQUIREMENTS.md v1.1
**Phase 3 selection:** Option A
**Last updated:** 2026-03-22

---

## Starter Kit Discovery Findings

- **Action pattern:** Single-file with telemetry; entrypoint: `export const main = instrumentEntrypoint(handler, { ...telemetryConfig, isSuccessful: isWebhookSuccessful })`; verify: `webhookVerify(params)` returns `{ success, error }`; body decode: `JSON.parse(atob(params.__ow_body))`; response: `{ statusCode: HTTP_OK, body: JSON.stringify(operations) }` (operations array).
- **Target domains:** `shipping-methods` (existing, to enhance); `get-delivery-estimates` (new, public web action — not a webhook, no `webhookVerify`).
- **Lib used:** `lib/adobe-commerce.js` (`webhookVerify`, `webhookErrorResponse`), `lib/http.js` (`HTTP_OK`), `lib/params.js` (`nonEmpty`, `allNonEmpty`).
- **Telemetry:** `actions/telemetry.js` exports `telemetryConfig` and `isWebhookSuccessful`; `actions/checkout-metrics.js` exports `checkoutMetrics` with per-domain counters. New `deliveryEstimatesCounter` needed for the new action.
- **HTTP client:** `got` v11 already in dependencies — used for external API calls (no new packages needed).
- **YAML:** `js-yaml` already in dependencies.
- **Config:** `app.config.yaml` — `commerce-checkout-starter-kit` package; `shipping-methods` action configured with `raw-http: true`, `final: true`, `require-adobe-auth: false`. New `get-delivery-estimates` action: `web: 'yes'`, `final: true`, `require-adobe-auth: false`, NO `raw-http: true` (query params arrive as flat `params.*`).
- **Onboarding:** `npm run create-shipping-carriers` → `node scripts/create-shipping-carriers.js shipping-carriers.yaml`.
- **Carrier config at runtime:** Following the kit pattern (same as `COMMERCE_PAYMENT_METHOD_CODES`), carrier codes + service levels are passed to the action as a JSON string env var `SHIPPING_CARRIERS_CONFIG`. `shipping-carriers.yaml` is Commerce-only (carrier registration); `service_levels` must NOT be added there as Commerce OOPE API rejects unknown fields.
- **Lint/format:** `biome.jsonc` extends `ultracite/core`; **double quotes**, **semicolons always**, **trailing commas everywhere**, **2-space indent**. Import order: node built-ins → blank → packages → blank → relative paths.
- **Node:** `>=22.0.0` / `nodejs:22` runtime.
- **ES Modules:** `"type": "module"` in `package.json`; `.js` extension required on all relative imports.

---

## Phase 5 Cleanup Preview (for DevOps — do not execute yet)

Actions to **keep:** `commerce-checkout-starter-kit-info`, `shipping-methods`, `get-delivery-estimates`
Actions to **remove:** `validate-payment`, `filter-payment`, `collect-taxes`, `collect-adjustment-taxes`, `commerce-events`, `3rd-party-events`, `generic`
YAMLs to **remove:** `payment-methods.yaml`, `tax-integrations.yaml`
YAMLs to **keep:** `shipping-carriers.yaml`

---

## Task Checklist

- [ ] TASK-1: Update `shipping-carriers.yaml` — add `service_levels` per carrier
- [ ] TASK-2: Update `app.config.yaml` — add `get-delivery-estimates` action + update `shipping-methods` inputs
- [ ] TASK-3: Update `env.dist` and `.env` — add 9 new env vars
- [ ] TASK-4: Update `actions/checkout-metrics.js` — add `deliveryEstimatesCounter`
- [ ] TASK-5: Run `npm run create-shipping-carriers` — register carriers with Commerce
- [ ] TASK-6: Implement `actions/shipping-methods/index.js` — call Shipping Estimates API, return estimates in `additional_data`
- [ ] TASK-7: Create `actions/get-delivery-estimates/index.js` — new public action
- [ ] TASK-8: Produce `API_SPEC.md` — storefront handoff document

---

## TASK-1: Update `shipping-carriers.yaml`

Add `service_levels` field to each carrier. This controls which service levels are requested from the Shipping Estimates API. The `service_levels` key is not consumed by the `create-shipping-carriers.js` onboarding script (it only reads `carrier.*` fields); it is used to populate `SHIPPING_CARRIERS_CONFIG` in the env.

**File:** `shipping-carriers.yaml`

```yaml
shipping_carriers:
  - carrier:
      code: 'DPS'
      title: 'Demo Postal Service'
      stores:
        - default
      countries:
        - US
        - CA
      sort_order: 10
      active: true
      tracking_available: true
      shipping_labels_available: true
      service_levels:
        - standard
        - express
  - carrier:
      code: 'Fedex'
      title: 'Fedex Service'
      stores:
        - default
      countries:
        - US
      sort_order: 50
      active: true
      tracking_available: false
      shipping_labels_available: true
      service_levels:
        - express
        - overnight
```

---

## TASK-2: Update `app.config.yaml`

Two changes:
1. Add `SHIPPING_ESTIMATES_API_KEY`, `SHIPPING_ORIGIN_*`, and `SHIPPING_CARRIERS_CONFIG` inputs to `shipping-methods`.
2. Add new `get-delivery-estimates` action.

**Changes to `shipping-methods` inputs section** (add after `ENABLE_TELEMETRY`):
```yaml
              SHIPPING_ESTIMATES_API_KEY: $SHIPPING_ESTIMATES_API_KEY
              SHIPPING_ORIGIN_COUNTRY_CODE: $SHIPPING_ORIGIN_COUNTRY_CODE
              SHIPPING_ORIGIN_POSTAL_CODE: $SHIPPING_ORIGIN_POSTAL_CODE
              SHIPPING_ORIGIN_CITY: $SHIPPING_ORIGIN_CITY
              SHIPPING_CARRIERS_CONFIG: $SHIPPING_CARRIERS_CONFIG
```

**New `get-delivery-estimates` action** (add after `shipping-methods` block, inside `commerce-checkout-starter-kit` package):
```yaml
          get-delivery-estimates:
            function: actions/get-delivery-estimates/index.js
            web: 'yes'
            runtime: nodejs:22
            inputs:
              LOG_LEVEL: debug
              SHIPPING_ESTIMATES_API_KEY: $SHIPPING_ESTIMATES_API_KEY
              SHIPPING_ORIGIN_COUNTRY_CODE: $SHIPPING_ORIGIN_COUNTRY_CODE
              SHIPPING_ORIGIN_POSTAL_CODE: $SHIPPING_ORIGIN_POSTAL_CODE
              SHIPPING_ORIGIN_CITY: $SHIPPING_ORIGIN_CITY
              DEFAULT_DESTINATION_COUNTRY_CODE: $DEFAULT_DESTINATION_COUNTRY_CODE
              DEFAULT_DESTINATION_POSTAL_CODE: $DEFAULT_DESTINATION_POSTAL_CODE
              DEFAULT_DESTINATION_CITY: $DEFAULT_DESTINATION_CITY
              SHIPPING_CARRIERS_CONFIG: $SHIPPING_CARRIERS_CONFIG
              ENABLE_TELEMETRY: true
            annotations:
              require-adobe-auth: false
              final: true
```

---

## TASK-3: Update `env.dist` and `.env`

**Add to `env.dist`** (after existing `COMMERCE_WEBHOOKS_PUBLIC_KEY` line):

```bash
# Shipping Estimates API
SHIPPING_ESTIMATES_API_KEY=
# Origin address (fulfillment center / warehouse)
SHIPPING_ORIGIN_COUNTRY_CODE=
SHIPPING_ORIGIN_POSTAL_CODE=
SHIPPING_ORIGIN_CITY=
# Default destination for PDP estimates (no customer address available)
DEFAULT_DESTINATION_COUNTRY_CODE=
DEFAULT_DESTINATION_POSTAL_CODE=
DEFAULT_DESTINATION_CITY=
# Carrier codes and service levels — keep in sync with shipping-carriers.yaml
# Format: JSON array of { "code": "...", "service_levels": ["..."] }
SHIPPING_CARRIERS_CONFIG=[{"code":"DPS","service_levels":["standard","express"]},{"code":"Fedex","service_levels":["express","overnight"]}]
```

**Copy these to `.env`** and populate with real values:
```bash
SHIPPING_ESTIMATES_API_KEY=pdw-bcn-2026-rr-a8f3e1b9
SHIPPING_ORIGIN_COUNTRY_CODE=US
SHIPPING_ORIGIN_POSTAL_CODE=<warehouse_postcode>
SHIPPING_ORIGIN_CITY=<warehouse_city>
DEFAULT_DESTINATION_COUNTRY_CODE=US
DEFAULT_DESTINATION_POSTAL_CODE=<default_zip>
DEFAULT_DESTINATION_CITY=<default_city>
SHIPPING_CARRIERS_CONFIG=[{"code":"DPS","service_levels":["standard","express"]},{"code":"Fedex","service_levels":["express","overnight"]}]
```

---

## TASK-4: Update `actions/checkout-metrics.js`

Add `deliveryEstimatesCounter` for the new public action. **Add inside the `defineMetrics` callback**, after `shippingMethodsCounter`:

```js
    // Delivery Estimates Metrics
    deliveryEstimatesCounter: meter.createCounter(
      "checkout.delivery_estimates.requests_total",
      {
        description: "Total number of delivery estimates requests.",
        valueType: ValueType.INT,
      },
    ),
```

---

## TASK-5: Run onboarding script

```bash
npm run create-shipping-carriers
```

Registers the carriers in `shipping-carriers.yaml` with the Commerce instance (requires `COMMERCE_BASE_URL` and OAuth credentials in `.env`).

---

## TASK-6: Implement `actions/shipping-methods/index.js`

Replace the scaffold with the full delivery-estimates-aware implementation.

**Key logic:**
1. `webhookVerify` → reject on failure
2. Decode body → extract `rateRequest` with `dest_country_id`, `dest_postcode`, `dest_city`
3. Parse `SHIPPING_CARRIERS_CONFIG` → carriers + service levels
4. Build today's UTC date as `ship_date`
5. Call `POST /api/shipping/estimates` with all carriers × service levels
6. Group estimates by `carrier_code`; build operations array with `additional_data` entries for estimate fields
7. On external API failure: return operations with `estimated_delivery: null` (graceful degradation)

---

## TASK-7: Create `actions/get-delivery-estimates/index.js`

New public web action. **Key logic:**
1. Read `country_code`, `postal_code`, `city` from params (query string); fall back to `DEFAULT_DESTINATION_*` env vars
2. Validate required env vars (`SHIPPING_ESTIMATES_API_KEY`, `SHIPPING_ORIGIN_*`)
3. Build today's UTC date as `ship_date`
4. Parse `SHIPPING_CARRIERS_CONFIG` → all carrier codes + service levels (flattened)
5. Call `POST /api/shipping/estimates`
6. Return `{ best_estimation }` with CORS header `Access-Control-Allow-Origin: *`
7. On failure: return `{ best_estimation: null, error: "Service unavailable" }` with HTTP 503

---

## TASK-8: Produce `API_SPEC.md`

Document the `get-delivery-estimates` public endpoint for the storefront team.

---

## Implementation Order Gate

**Do not proceed to TASK-6/7 until TASK-1 through TASK-5 are complete and verified.**
