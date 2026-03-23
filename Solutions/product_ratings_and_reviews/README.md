# Product UGC Middleware

An Adobe App Builder extension that exposes product reviews, ratings, and Q&A
(User-Generated Content) to the EDS/Edge Delivery storefront via public CORS
web actions.

## Overview

The extension acts as a secure proxy between the browser and an external UGC
API. The upstream bearer token is kept server-side in App Builder — no
credentials are ever exposed to the client.

```
Browser (EDS block) → App Builder actions (ugc/*) → UGC API
                       bearer token injected here
```

### Actions

| Action                | Method | Description                                               |
| --------------------- | ------ | --------------------------------------------------------- |
| `ugc/get-product-ugc` | GET    | Reviews + ratings + Q&A in one call (recommended for PDP) |
| `ugc/get-reviews`     | GET    | List reviews for a SKU                                    |
| `ugc/get-ratings`     | GET    | Ratings summary for a SKU                                 |
| `ugc/get-questions`   | GET    | Questions with nested answers for a SKU                   |
| `ugc/create-review`   | POST   | Submit a review                                           |
| `ugc/create-rating`   | POST   | Submit a rating                                           |
| `ugc/create-question` | POST   | Submit a question                                         |
| `ugc/create-answer`   | POST   | Submit an answer to a question                            |
| `ugc/delete-review`   | DELETE | Delete a review                                           |
| `ugc/delete-rating`   | DELETE | Delete a rating                                           |
| `ugc/delete-question` | DELETE | Delete a question (cascades to answers)                   |
| `ugc/delete-answer`   | DELETE | Delete a specific answer                                  |

All actions are public (`require-adobe-auth: false`) and include CORS headers
on every response.

## Prerequisites

- Node.js >= 22
- [Adobe I/O CLI](https://developer.adobe.com/runtime/docs/guides/tools/cli_install/)
  (`npm install -g @adobe/aio-cli`)
- An Adobe Developer Console project with an App Builder workspace
- Access to the external UGC API and its bearer token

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

Edit `.env` and fill in the two required values:

```dotenv
UGC_API_BEARER_TOKEN=<bearer token for the external UGC API>
UGC_API_BASE_URL=<base URL of the external UGC API>
```

### 4. Deploy

```bash
aio app deploy
```

## Development

### Run tests

```bash
npm test
```

### Local development server

```bash
aio app dev
```

### Lint & format

```bash
npm run code:report        # check only
npm run code:lint:fix      # auto-fix lint issues
npm run code:format:fix    # auto-fix formatting
```

## Project structure

```
actions/
├── constants.js              # Shared HTTP constants
├── responses.js              # Shared response helpers (starter-kit-info)
├── starter-kit-info/         # Required platform action — do not delete
└── ugc/
    ├── utils.js              # Shared proxy helpers (corsHeaders, proxyRequest, …)
    ├── actions.config.yaml   # Action declarations for the ugc package
    ├── get-product-ugc/
    ├── get-reviews/
    ├── get-ratings/
    ├── get-questions/
    ├── create-review/
    ├── create-rating/
    ├── create-question/
    ├── create-answer/
    ├── delete-review/
    ├── delete-rating/
    ├── delete-question/
    └── delete-answer/
test/
└── actions/ugc/              # Unit tests (100% statement coverage)
docs/
├── PRODUCT_RATINGS_AND_REVIEWS.md   # UGC API contract reference
└── STOREFRONT_INTEGRATION_GUIDE.md  # EDS/Edge Delivery integration guide
```

## Documentation

- **[UGC API Contract](docs/PRODUCT_RATINGS_AND_REVIEWS.md)** — upstream API
  reference including request/response shapes and edge cases
- **[Storefront Integration Guide](docs/STOREFRONT_INTEGRATION_GUIDE.md)** —
  how to call these actions from an EDS block, with JS helper module and usage
  patterns

## References

- [Adobe App Builder](https://developer.adobe.com/app-builder/docs/overview/)
- [Adobe I/O Runtime](https://developer.adobe.com/runtime/docs/)
- [Adobe Commerce Extensibility](https://developer.adobe.com/commerce/extensibility/)
