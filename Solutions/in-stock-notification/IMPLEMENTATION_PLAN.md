# Implementation Plan: In-Stock Notifications Middleware

## Status Legend

- `[ ]` Not started
- `[~]` In progress
- `[x]` Complete

---

## Phase 4: Code Generation & Implementation

### Step 1 — Configuration Files (MUST complete before runtime actions)

- [x] **1.1** Add `STOCK_NOTIFICATIONS_API_BASE_URL` and `STOCK_NOTIFICATIONS_API_KEY` to `env.dist`
- [x] **1.2** Add `stock-notifications` package block to `app.config.yaml` (includes `$include`, alarm trigger, and rule)
- [x] **1.3** Create `actions/stock-notifications/actions.config.yaml` with definitions for all 5 actions
- [x] **1.4** Modify `actions/stock/commerce/consumer/index.js` — add fire-and-forget fan-out to `stock-notifications/back-in-stock`

### Step 2 — Public Proxy Web Actions

- [x] **2.1** Create `actions/stock-notifications/check-status/index.js`
- [x] **2.2** Create `actions/stock-notifications/subscribe/index.js`
- [x] **2.3** Create `actions/stock-notifications/unsubscribe/index.js`

### Step 3 — Back-in-Stock Event Handler (6-file pattern)

- [x] **3.1** Create `actions/stock-notifications/back-in-stock/index.js` (orchestrator)
- [x] **3.2** Create `actions/stock-notifications/back-in-stock/validator.js`
- [x] **3.3** Create `actions/stock-notifications/back-in-stock/transformer.js`
- [x] **3.4** Create `actions/stock-notifications/back-in-stock/pre.js` (transition detection + SKU resolution + dedup)
- [x] **3.5** Create `actions/stock-notifications/back-in-stock/sender.js`
- [x] **3.6** Create `actions/stock-notifications/back-in-stock/post.js`

### Step 4 — Scheduled Fallback Action

- [x] **4.1** Create `actions/stock-notifications/scheduler/index.js`

---

## Phase 4+ — Testing

### Step 5 — Unit Tests (Tester skill)

- [x] **5.1** `test/actions/stock-notifications/check-status/check-status.test.js`
- [x] **5.2** `test/actions/stock-notifications/subscribe/subscribe.test.js`
- [x] **5.3** `test/actions/stock-notifications/unsubscribe/unsubscribe.test.js`
- [x] **5.4** `test/actions/stock-notifications/back-in-stock/validator.test.js`
- [x] **5.5** `test/actions/stock-notifications/back-in-stock/transformer.test.js`
- [x] **5.6** `test/actions/stock-notifications/back-in-stock/pre.test.js`
- [x] **5.7** `test/actions/stock-notifications/back-in-stock/sender.test.js`
- [x] **5.8** `test/actions/stock-notifications/back-in-stock/post.test.js`
- [x] **5.9** `test/actions/stock-notifications/back-in-stock/back-in-stock.test.js` (index)
- [x] **5.10** `test/actions/stock-notifications/scheduler/scheduler.test.js`

---

## Phase 5 — Scaffolding Cleanup & Deployment Readiness (DevOps)

- [x] **6.1** No unused stock-notifications scaffolding — all 5 actions in use
- [x] **6.2** Validated: `app.config.yaml` → `actions.config.yaml` → action files all resolve correctly; import paths fixed (`../../constants`, `../../oauth1a`, `../../responses`, `../../utils`)
- [x] **6.3** `env.dist` audited — all variables documented with comments
- [x] **6.4** Biome lint/format clean — 0 errors, 0 warnings across all 10 stock-notifications files
- [x] **6.5** Deployment readiness checklist complete

---

## Phase 6 — Documentation (Technical Writer)

- [x] **7.1** Update `README.md` with new actions, env vars, and usage

---

## Acceptance Criteria Reference

See `REQUIREMENTS.md` → Master Checklist for the full list of acceptance criteria that must be met before marking this implementation complete.
