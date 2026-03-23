# In-Stock Notifications — Adobe App Builder Middleware

An Adobe Developer App Builder application that delivers real-time and scheduled back-in-stock email notifications for an Adobe Commerce storefront.

_Table of contents_:

- [**Overview**](#overview)
- [**Architecture**](#architecture)
- [**Prerequisites**](#prerequisites)
- [**Setup**](#setup)
- [**Environment Variables**](#environment-variables)
- [**Actions**](#actions)
  - [Public Web Actions (Storefront API)](#public-web-actions-storefront-api)
  - [Internal Event Handler](#internal-event-handler)
  - [Scheduled Fallback](#scheduled-fallback)
- [**Storefront Integration**](#storefront-integration)
- [**Deployment**](#deployment)
- [**Development**](#development)
- [**References**](#references)

---

## Overview

When a product goes out of stock, shoppers can subscribe to be notified when it becomes available again. This middleware:

1. Exposes three public REST endpoints (no Adobe auth) for the storefront to **check**, **subscribe**, and **unsubscribe** notification requests.
2. Listens for `cataloginventory_stock_item_save_commit_after` Commerce events and, on a back-in-stock transition, calls the external notification API to dispatch emails.
3. Runs a **15-minute cron fallback** that polls inventory for all tracked SKUs and sends any missed notifications.

All notification records are stored in an external notifications service. App Builder State is used only for deduplication (24-hour TTL per SKU) and for tracking which SKUs have active subscribers.

---

## Architecture

```
Storefront (EDS)
  │
  ├─ GET  /stock-notifications/check-status   ──► check-status action  ──► External Notifications API
  ├─ POST /stock-notifications/subscribe      ──► subscribe action     ──► External Notifications API
  │                                                    │                         + State (tracked-skus)
  └─ POST /stock-notifications/unsubscribe    ──► unsubscribe action   ──► External Notifications API

Adobe Commerce
  │
  └─ observer.cataloginventory_stock_item_save_commit_after
       │
       └─ stock/commerce/consumer
            │
            └─ (fan-out, fire-and-forget) ──► stock-notifications/back-in-stock
                                                   │  validator → transformer → pre → sender → post
                                                   ├─ pre:    SKU resolution (Commerce REST)
                                                   │          + dedup check (State)
                                                   ├─ sender: POST /:sku/notify (External API)
                                                   └─ post:   write dedup key (State, TTL 24h)

Alarm Trigger (every 15 min)
  └─ stock-notifications/scheduler
       └─ For each tracked SKU: check inventory (Commerce REST) → notify if in-stock → dedup write
```

---

## Prerequisites

### App Builder project

Go to the [Adobe Developer Console](https://developer.adobe.com/console):

- Click **Create project from template** → select **App Builder**.
- Give the project a name and select (or create) a **Stage** workspace.
- Add the following API services (use the default OAuth Server-to-Server credential):
  - I/O Events
  - I/O Management API
  - Adobe I/O Events for Adobe Commerce
  - Adobe Commerce as a Cloud Service _(SaaS only)_
- Download the [workspace configuration JSON](https://developer.adobe.com/commerce/extensibility/events/project-setup/#download-the-workspace-configuration-file) and save it as `workspace.json` in `scripts/onboarding/config/`.

### Commerce Integration (PaaS only)

If running against Adobe Commerce PaaS, create an OAuth integration:

- In Commerce Admin: **System > Extensions > Integrations → Add New Integration**.
- Grant access to all API resources.
- Activate the integration and copy the four OAuth credentials.

### External Notifications API access

Obtain the base URL and Bearer token for the external notifications service. See [`docs/STOCK_NOTIFICATIONS.md`](docs/STOCK_NOTIFICATIONS.md) for the full API contract.

---

## Setup

```bash
# 1. Clone / unzip the project
cp env.dist .env          # copy the env template
# Fill in all values — see Environment Variables below

# 2. Install dependencies
npm install

# 3. Select your App Builder workspace
aio login
aio console org select
aio console project select
aio console workspace select
aio app use              # choose 'm' (merge)

# 4. Deploy and onboard
aio app deploy
npm run onboard          # creates event provider + registrations in Adobe I/O
npm run commerce-event-subscribe   # subscribes Commerce to the stock event fields
```

---

## Environment Variables

Copy `env.dist` to `.env` and fill in every value before deploying.

### Adobe I/O / IMS (required for all deployments)

| Variable                        | Description                                                               |
| ------------------------------- | ------------------------------------------------------------------------- |
| `OAUTH_BASE_URL`                | IMS token endpoint (default: `https://ims-na1.adobelogin.com/ims/token/`) |
| `IO_MANAGEMENT_BASE_URL`        | Adobe I/O Events management API base URL                                  |
| `OAUTH_CLIENT_ID`               | OAuth Server-to-Server client ID (from Developer Console)                 |
| `OAUTH_CLIENT_SECRET`           | OAuth Server-to-Server client secret                                      |
| `OAUTH_TECHNICAL_ACCOUNT_ID`    | Technical account ID                                                      |
| `OAUTH_TECHNICAL_ACCOUNT_EMAIL` | Technical account email                                                   |
| `OAUTH_ORG_ID`                  | IMS organization ID                                                       |
| `OAUTH_SCOPES`                  | Required IMS scopes (see `env.dist` for the full default list)            |
| `IO_CONSUMER_ID`                | Organization ID from workspace JSON (`project.org.id`)                    |
| `IO_PROJECT_ID`                 | Project ID from workspace JSON (`project.id`)                             |
| `IO_WORKSPACE_ID`               | Workspace ID from workspace JSON (`project.workspace.id`)                 |
| `EVENT_PREFIX`                  | Unique prefix prepended to event names (e.g., your merchant identifier)   |

### Commerce (PaaS — OAuth 1.0a)

| Variable                       | Description                                  |
| ------------------------------ | -------------------------------------------- |
| `COMMERCE_BASE_URL`            | Commerce REST base URL, ending with `/rest/` |
| `COMMERCE_CONSUMER_KEY`        | OAuth integration consumer key               |
| `COMMERCE_CONSUMER_SECRET`     | OAuth integration consumer secret            |
| `COMMERCE_ACCESS_TOKEN`        | OAuth integration access token               |
| `COMMERCE_ACCESS_TOKEN_SECRET` | OAuth integration access token secret        |

> For **SaaS**, leave the `COMMERCE_CONSUMER_*` / `COMMERCE_ACCESS_TOKEN*` variables blank. The app will automatically use IMS OAuth Server-to-Server instead.

### Commerce (shared)

| Variable                               | Description                                                                                                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `COMMERCE_BASE_URL`                    | Commerce REST base URL (PaaS: `https://<host>/rest/`; SaaS: `https://na1-sandbox.api.commerce.adobe.com/<tenant>/`) |
| `COMMERCE_GRAPHQL_ENDPOINT`            | Commerce GraphQL endpoint (if needed by upstream actions)                                                           |
| `COMMERCE_ADOBE_IO_EVENTS_MERCHANT_ID` | Merchant ID for the Adobe I/O Events module in Commerce (alphanumeric + underscores only)                           |

### Stock Notifications API (required)

| Variable                           | Description                                                        |
| ---------------------------------- | ------------------------------------------------------------------ |
| `STOCK_NOTIFICATIONS_API_BASE_URL` | Base URL of the external notifications service (no trailing slash) |
| `STOCK_NOTIFICATIONS_API_KEY`      | Static Bearer token for the notifications service — keep secret    |

---

## Actions

### Public Web Actions (Storefront API)

These three actions are publicly accessible (`require-adobe-auth: false`) and include CORS headers for browser requests from the EDS storefront.

---

#### `stock-notifications/check-status`

Check whether a given email address is subscribed to back-in-stock alerts for a SKU.

**Method:** `GET`
**Auth:** none (public)

**Query parameters:**

| Parameter | Required | Description              |
| --------- | -------- | ------------------------ |
| `sku`     | yes      | Product SKU              |
| `email`   | yes      | Subscriber email address |

**Example request:**

```bash
curl "https://<runtime-host>/api/v1/web/<ns>/stock-notifications/check-status?sku=ADB153&email=shopper@example.com"
```

**Example response (subscribed):**

```json
{
  "success": true,
  "subscribed": true,
  "sku": "ADB153",
  "email": "shopper@example.com"
}
```

---

#### `stock-notifications/subscribe`

Subscribe an email address to back-in-stock notifications for a SKU. On success the SKU is added to the `tracked-skus` list in App Builder State so the scheduler can poll it.

**Method:** `POST`
**Auth:** none (public)
**Content-Type:** `application/json`

**Request body:**

```json
{ "sku": "ADB153", "email": "shopper@example.com" }
```

**Example request:**

```bash
curl -X POST "https://<runtime-host>/api/v1/web/<ns>/stock-notifications/subscribe" \
  -H "Content-Type: application/json" \
  -d '{"sku":"ADB153","email":"shopper@example.com"}'
```

**Example response:**

```json
{ "success": true, "sku": "ADB153", "email": "shopper@example.com" }
```

---

#### `stock-notifications/unsubscribe`

Unsubscribe an email address from back-in-stock notifications for a SKU.

**Method:** `POST`
**Auth:** none (public)
**Content-Type:** `application/json`

**Request body:**

```json
{ "sku": "ADB153", "email": "shopper@example.com" }
```

**Example request:**

```bash
curl -X POST "https://<runtime-host>/api/v1/web/<ns>/stock-notifications/unsubscribe" \
  -H "Content-Type: application/json" \
  -d '{"sku":"ADB153","email":"shopper@example.com"}'
```

**Example response:**

```json
{ "success": true, "sku": "ADB153", "email": "shopper@example.com" }
```

---

### Internal Event Handler

#### `stock-notifications/back-in-stock`

Internal action (`require-adobe-auth: true`, `web: no`) invoked by `stock/commerce/consumer` as a fire-and-forget fan-out whenever a `cataloginventory_stock_item_save_commit_after` event is received.

**Flow:**

1. **Validator** — verifies the event payload has a `product_id`, `qty`, and `is_in_stock` field.
2. **Transformer** — normalises types (`productId` string, `qty` float, `isInStock` boolean, `origIsInStock` from `_origData`).
3. **Pre-processor** — skips if the item is out-of-stock; skips if there was no out-of-stock → in-stock transition (using `_origData`); resolves the SKU from Commerce REST API using the `product_id`; checks the 24-hour dedup key in App Builder State and skips if already notified.
4. **Sender** — calls `POST /:sku/notify` on the external notifications API.
5. **Post-processor** — writes the 24-hour dedup key to App Builder State.

This action is **idempotent**: duplicate events within 24 hours are silently skipped.

---

### Scheduled Fallback

#### `stock-notifications/scheduler`

Runs every **15 minutes** via an alarm trigger. Acts as a safety net for any notifications missed by the event-driven path (e.g., during an App Builder cold-start or a brief event delivery failure).

**Flow:**

1. Reads the `tracked-skus` list from App Builder State.
2. For each SKU: checks the 24-hour dedup key; calls the Commerce REST inventory API; if the item is in-stock and not yet notified, calls `POST /:sku/notify` and writes the dedup key.
3. Returns a summary of `{ notified, skipped, errors }` counts.

---

## Storefront Integration

The public web actions are designed to be called directly from the EDS storefront (or any browser-based client). The action URLs follow the standard App Builder web action pattern:

```
https://[adobeioruntime.net]/api/v1/web/[namespace]/stock-notifications/[action]
```

Where `[namespace]` is your App Builder namespace (typically `[org]-[project]-[workspace]`). You can find the exact URLs after deployment by running:

```bash
aio app get-url
```

**CORS** is pre-configured on all three public actions (`Access-Control-Allow-Origin: *`). For production, consider restricting the origin to your storefront domain.

**Pre-flight requests** (`OPTIONS`) are handled and return `200 OK` immediately.

---

## Deployment

### First deploy

```bash
aio app deploy
npm run onboard
npm run commerce-event-subscribe
```

### Subsequent deploys

```bash
aio app deploy
```

### Verify deployment

```bash
aio app get-url                    # list deployed action URLs
aio runtime action list            # confirm all 5 stock-notifications actions are present
aio runtime trigger list           # confirm stock-notifications-cron trigger exists
aio runtime rule list              # confirm stock-notifications-cron-rule is active
```

### Supported Commerce versions

| Commerce Version | Supported |
| ---------------- | --------- |
| 2.4.4            | yes       |
| 2.4.5            | yes       |
| 2.4.6            | yes       |
| 2.4.7            | yes       |
| 2.4.8            | yes       |
| 2.4.9            | yes       |

---

## Development

### Local development server

```bash
aio app dev
```

### Run tests

```bash
npm test
npm test -- --coverage    # with coverage report
```

### Lint and format

```bash
npm run code:report          # check for lint errors
npm run code:lint:fix        # auto-fix lint issues
npm run code:format:fix      # auto-fix formatting
```

### Invoke an action locally

```bash
aio app dev   # start local server in one terminal, then in another:
aio runtime action invoke stock-notifications/check-status \
  --param sku ADB153 \
  --param email shopper@example.com \
  --result
```

---

## References

- [Adobe Commerce Integration Starter Kit](https://developer.adobe.com/commerce/extensibility/starter-kit/integration/)
- [Adobe Developer App Builder](https://developer.adobe.com/app-builder/docs/overview/)
- [Adobe I/O Events for Adobe Commerce](https://developer.adobe.com/commerce/extensibility/events/)
- [App Builder State (`@adobe/aio-lib-state`)](https://github.com/adobe/aio-lib-state)
- [External Notifications API contract](docs/STOCK_NOTIFICATIONS.md)
