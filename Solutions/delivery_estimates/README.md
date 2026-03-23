# Delivery Estimates

An Adobe App Builder extension that provides delivery date estimates for
Adobe Commerce storefronts. It wraps an external Shipping Estimates API
behind a BFF (backend-for-frontend) action and enriches checkout shipping
methods with estimated delivery dates via a webhook.

## Overview

The extension keeps the upstream API key server-side in App Builder so no
credentials are exposed to the browser. It provides two integration points:

```
Storefront (PDP / Cart) → get-delivery-estimates action → Shipping Estimates API
                          API key injected here

Commerce checkout → shipping-methods webhook → Shipping Estimates API
                    API key injected here
```

### Actions

| Action                  | Type              | Description                                                                      |
| ----------------------- | ----------------- | -------------------------------------------------------------------------------- |
| `get-delivery-estimates`| Public web action | BFF for storefront — returns the best delivery estimate for a given destination  |
| `shipping-methods`      | Webhook action    | Enriches shipping rates with delivery dates in `additional_data` during checkout |

Both custom actions are public (`require-adobe-auth: false`). The
`shipping-methods` action uses `raw-http: true` for webhook signature
verification.

## Prerequisites

- Node.js >= 22
- [Adobe I/O CLI](https://developer.adobe.com/runtime/docs/guides/tools/cli_install/)
  (`npm install -g @adobe/aio-cli`)
- An Adobe Developer Console project with an App Builder workspace
- Access to the external Shipping Estimates API and its bearer token
  (see `docs/SHIPPING_ESTIMATES.md`)

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Link to your App Builder project

```bash
aio login
aio console org select
aio console project select
aio console workspace select
aio app use   # choose 'm' (merge)
```

### 3. Configure environment

```bash
cp env.dist .env
```

Edit `.env` and fill in the required values:

```dotenv
# Shipping Estimates API
SHIPPING_ESTIMATES_API_KEY=<bearer token for the external API>

# Origin address (warehouse / fulfillment center)
SHIPPING_ORIGIN_COUNTRY_CODE=US
SHIPPING_ORIGIN_POSTAL_CODE=<warehouse zip>
SHIPPING_ORIGIN_CITY=<warehouse city>

# Default destination for PDP estimates (when no customer address is available)
DEFAULT_DESTINATION_COUNTRY_CODE=US
DEFAULT_DESTINATION_POSTAL_CODE=<default zip>
DEFAULT_DESTINATION_CITY=<default city>

# Carrier codes and service levels — keep in sync with shipping-carriers.yaml
SHIPPING_CARRIERS_CONFIG=[{"code":"DPS","service_levels":["standard","express"]},{"code":"Fedex","service_levels":["express","overnight"]}]
```

Sync OAuth credentials from your workspace:

```bash
npm run sync-oauth-credentials
```

### 4. Register shipping carriers

```bash
npm run create-shipping-carriers
```

### 5. Deploy

```bash
aio app deploy
```

### 6. Configure the shipping webhook

After deploying, register the `shipping-methods` webhook in Commerce:

| Field          | Value                                                                           |
| -------------- | ------------------------------------------------------------------------------- |
| Webhook Method | `plugin.out_of_process_shipping_methods.api.shipping_rate_repository.get_rates` |
| Webhook Type   | `after`                                                                         |
| Required       | Optional (allows fallback to default shipping)                                  |
| Timeout        | 5000 ms                                                                         |

## Development

### Run tests

```bash
npm test
```

### Local development server

```bash
aio app dev
```

### Lint and format

```bash
npm run code:check       # check only
npm run lint             # auto-fix lint issues
npm run format           # auto-fix formatting
```

## Project structure

```
actions/
├── checkout-metrics.js               # Telemetry counters
├── telemetry.js                      # Telemetry config
├── utils.js                          # Shared action utilities
├── commerce-checkout-starter-kit-info/  # Required platform action — do not delete
├── get-delivery-estimates/           # Public BFF action (PDP / Cart)
└── shipping-methods/                 # Webhook action (checkout)
lib/
├── adobe-auth.js                     # IMS / integration auth helpers
├── adobe-commerce.js                 # Webhook verify, Commerce API client
├── env.js                            # Environment variable helpers
├── http.js                           # HTTP constants
├── key-values.js                     # aio-lib-state helpers
└── params.js                         # Parameter validation
scripts/
├── create-shipping-carriers.js       # Register carriers in Commerce
├── get-shipping-carriers.js          # List registered carriers
└── sync-oauth-credentials.js         # Sync OAuth creds from workspace
test/                                 # Unit tests (Vitest)
docs/
└── SHIPPING_ESTIMATES.md             # External API contract reference
```

## Documentation

- **[Shipping Estimates API Contract](docs/SHIPPING_ESTIMATES.md)** — upstream
  API reference including request/response shapes and edge cases
- **[Storefront API Spec](docs/STOREFRONT_API_SPEC.md)** — how to call the
  `get-delivery-estimates` action from an EDS storefront
- **[API Spec](docs/API_SPEC.md)** — detailed endpoint contract for the BFF action

## References

- [Adobe App Builder](https://developer.adobe.com/app-builder/docs/overview/)
- [Adobe I/O Runtime](https://developer.adobe.com/runtime/docs/)
- [Adobe Commerce Extensibility](https://developer.adobe.com/commerce/extensibility/)
- [Checkout Starter Kit](https://developer.adobe.com/commerce/extensibility/starter-kit/checkout/)
