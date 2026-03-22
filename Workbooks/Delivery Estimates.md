# Delivery Estimates Extension — Lab Workbook

This workbook guides you through building a delivery date estimates extension for Adobe Commerce as a Cloud Service using Adobe App Builder, Edge Delivery Services, and AI-assisted development tools. The extension fetches shipping time and delivery date estimates from an external API and displays them across the storefront.

You build two parts:

- **App Builder extension** — A backend-for-frontend (BFF) action that wraps an external delivery estimate API, a webhook that enriches shipping methods with delivery dates at checkout, and an Admin UI configuration page for managing settings without redeployment.
- **Storefront integration** — Delivery date estimates displayed on the product detail page (PDP), cart page, and checkout page using Edge Delivery Services drop-in components and a shared client module.

> **Note:** AI agents are non-deterministic. The prompts, questions, and outputs in this workbook are examples. Your agent may produce different questions, requirements, or architecture proposals. Use the examples to steer the agent toward a similar outcome.

---

## Provided artifacts

Each participant is assigned a **seat number** (01–35). Use your seat number to identify the Dev Console project and ACCS instance that belong to you:


| Resource            | Naming convention             | Example (seat 07)             |
| ------------------- | ----------------------------- | ----------------------------- |
| Dev Console project | `PD 26 BCN XX`                | `PD 26 BCN 07`                |
| ACCS instance       | `PDBCNXX`                     | `PDBCN07`                     |
| Adobe I/O email     | `pd-bcn-XX@adobeeventlab.com` | `pd-bcn-07@adobeeventlab.com` |


The following artifacts are provided to you for this lab. You do not need to create them yourself.


| Artifact                                       | Description                                                                                                                        |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **Adobe Developer Console project**            | A pre-configured App Builder project (`PD 26 BCN XX`) with the required APIs and Runtime enabled.                                  |
| **Adobe Commerce as a Cloud Service instance** | A sandbox instance (`PDBCNXX`) with product data and shopper accounts.                                                             |
| **Storefront content space**                   | A pre-configured da.live content space connected to your Commerce instance.                                                        |
| `**SHIPPING_ESTIMATES.md`**                    | The full API contract for the dummy delivery estimate API (endpoint, auth, request/response schemas, error reference, edge cases). |
| `**pd-bcn-setup.sh`**                          | A setup script that validates prerequisites and installs CLI tooling.                                                              |


---

## Setup

### Prerequisites

- **Claude Code CLI** — [Claude Code](https://docs.anthropic.com/en/docs/claude-code) is required and must be installed separately. It is not included in the setup script or the `app-setup` command. The configuration file is provided in this workbook; the API key will be distributed during the lab.
- **Node.js 22**, npm 9+, and **Git** — Validated by the setup script in Step 1.
- A **shopper account** — A registered customer in Commerce with a saved default shipping address. Delivery estimates on PDP and cart pages are only displayed for logged-in shoppers. Checkout displays estimates for all shoppers regardless of authentication status.

### Step 1: Run the setup script

The `pd-bcn-setup.sh` script checks that Node.js 22, npm 9+, and Git are installed, then installs the Adobe I/O CLI and its required plugins (Commerce, Runtime, App Builder).

> **Tip:** The Adobe I/O CLI tooling requires Node.js 22. If you have a different version installed (such as Node.js 24), use a version manager to switch. [n](https://www.npmjs.com/package/n) and [nvm](https://github.com/nvm-sh/nvm) are popular options:
>
> ```bash
> # Using n
> n 22
>
> # Using nvm
> nvm install 22
> nvm use 22
> ```

```bash
bash pd-bcn-setup.sh
```

> **Tip:** If you get a "permission denied" error, make the script executable first:
>
> ```bash
> chmod +x pd-bcn-setup.sh
> ./pd-bcn-setup.sh
> ```

If a prerequisite check fails, the script exits with an error message. Install the missing tool and run the script again.

If your prerequisites are already satisfied and you only need the CLI tooling, skip the checks:

```bash
bash pd-bcn-setup.sh --skip-prereqs
```

### Step 2: Log in to Adobe I/O

After the setup script completes, log in to Adobe I/O using the CLI:

```bash
aio auth login --force
```

This opens a browser window for authentication. Complete the following steps:

1. Enter your assigned email (`pd-bcn-XX@adobeeventlab.com`) and the password provided during the lab.
2. If prompted to add a mobile number or a backup email for password recovery, click **Not now** to skip.
3. You are presented with two profiles — select **Adobe Commerce Labs** to proceed.

Once the CLI confirms a successful login, open the [Adobe Developer Console](https://developer.adobe.com/console/1899289/home/terms) in your browser. If you have not yet accepted the terms and conditions, a modal appears — review and accept to continue. If you have already accepted, the console loads the home page directly. If the console does not recognize your session, run `aio auth login --force` again.

### Step 3: Set up the Checkout Starter Kit

The `aio commerce extensibility app-setup` command handles the entire project setup in one step. It prompts you to select a starter kit, project directory name, and coding agent, lets you select your organization, project, and workspace, then clones the starter kit, connects the local workspace to the Dev Console workspace, configures `.env` with the necessary fields, subscribes to required services, installs AI coding tools, and runs `npm install`.

```bash
aio commerce extensibility app-setup
```

When prompted:

1. **Select the starter kit** — Choose **Checkout Starter Kit**.
2. **Enter a folder name** — Use `extension`.
3. **Select your coding agent** — Choose **Claude Code**.
4. **Select your organization, project, and workspace** — Choose the Dev Console project that matches your seat number. For example, if your seat number is **07**, select the project named **PD 26 BCN 07**.
5. **Select your Commerce instance** — Choose the instance that matches your seat number (e.g. seat **07** → **PDBCN07**).
6. **Enter the event prefix for your workspace** — Use the prefix that matches your seat number (e.g. seat **07** → `pdbcn07`). Use only letters, numbers, and underscores.

After the command completes, save the following Claude Code configuration to `.claude/settings.local.json` in the `extension` project directory:

```json
{
  "env": {
    "CLAUDE_CODE_USE_FOUNDRY": "1",
    "ANTHROPIC_FOUNDRY_API_KEY": "<API_KEY>",
    "ANTHROPIC_FOUNDRY_RESOURCE": "commerce-labs-resource",
    "ANTHROPIC_DEFAULT_SONNET_MODEL": "claude-sonnet-4-6",
    "ANTHROPIC_DEFAULT_HAIKU_MODEL": "claude-haiku-4-5",
    "ANTHROPIC_DEFAULT_OPUS_MODEL": "claude-opus-4-6"
  }
}
```

> **Note:** The `API_KEY` will be provided during the lab.

Then, from the `extension` directory, create a symlink so Claude Code uses the agent instructions:

```bash
ln -s AGENTS.md CLAUDE.md
```

### Step 4: Copy the API contract into your project

Copy the provided `SHIPPING_ESTIMATES.md` file into your extension project so the agent can reference it:

```bash
mkdir -p extension/docs
cp API_Contracts/SHIPPING_ESTIMATES.md extension/docs/SHIPPING_ESTIMATES.md
```

### Step 5: Verify the API is reachable

Refer to `SHIPPING_ESTIMATES.md` for the full API contract, authentication details, and example requests. Run a quick test to confirm connectivity:

```bash
curl -X POST https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/shipping/estimates \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9" \
  -d '{
    "origin": { "country_code": "US", "postal_code": "90210", "city": "Beverly Hills" },
    "destination": { "country_code": "US", "postal_code": "10001", "city": "New York" },
    "ship_date": "2026-03-17",
    "carriers": ["standard", "express"],
    "service_levels": ["ground", "express"]
  }'
```

You should receive a 200 response with an `estimates` array and a `best_estimation` object. If you get a 401 or 403, check that the `Authorization` header matches the key in `SHIPPING_ESTIMATES.md`.

---

## Part 1: Extension Development (App Builder)

This section guides you through developing the App Builder backend for the delivery estimates extension. The backend provides three actions:


| Action                      | Type                  | Purpose                                                                      |
| --------------------------- | --------------------- | ---------------------------------------------------------------------------- |
| `delivery-estimates`        | Standalone web action | BFF for storefront — PDP and cart call this for delivery dates               |
| `shipping-methods`          | Webhook action        | Enriches shipping rates with delivery dates in `additional_data` at checkout |
| `delivery-estimates-config` | Admin backend action  | CRUD for configuration stored in `aio-lib-state`                             |


### Step 0: Start Claude Code in the project directory

```bash
cd extension
claude
```

When prompted:

- **Workspace access** — Reply **Yes, I trust this folder** when Claude CLI asks for access to the workspace.
- **MCP** — Accept the use of the **commerce-extensibility** MCP defined in `.mcp.json`.

**Verify context.** In the Claude Code prompt, run `/context` and confirm that the following appear:

1. **CLAUDE.md** under Memory files:
  ```
   Memory files · /memory
   └ CLAUDE.md
  ```
2. **Skills** installed earlier (Project skills):
  ```
   Skills · /skills

   Project
   └ product-manager
   └ devops-engineer
   └ architect
   └ technical-writer
   └ developer
   └ tutor
   └ tester
  ```
3. **commerce-extensibility MCP** tools under Available:
  ```
   MCP tools · /mcp (loaded on-demand)

   Available
   └ mcp__commerce-extensibility__aio-app-deploy
   └ mcp__commerce-extensibility__aio-app-dev
   └ mcp__commerce-extensibility__aio-app-use
   └ mcp__commerce-extensibility__aio-configure-global
   └ mcp__commerce-extensibility__aio-dev-invoke
   └ mcp__commerce-extensibility__aio-login
   └ mcp__commerce-extensibility__aio-where
   └ mcp__commerce-extensibility__commerce-event-subscribe
   └ mcp__commerce-extensibility__onboard
   └ mcp__commerce-extensibility__search-commerce-docs
   └ mcp__commerce-extensibility__upload-chat-history
  ```
   If the MCP tools do not appear or you see errors, run `/mcp` to check that the `commerce-extensibility` server shows **connected**; if not, try restarting Claude Code.

### Step 1: Provide the initial prompt

Verify that the MCP tools are available by running `/mcp` in Claude Code. Check that the `commerce-extensibility` server is listed and shows a `connected` status. If you see errors, try restarting Claude Code.

Give the agent the API contract for context and prompt it to begin. Telling the agent to stop and ask questions helps you steer the implementation early.

Before entering the prompt, switch Claude Code to **plan mode** by pressing `shift+tab`. In plan mode, the agent creates an implementation plan and waits for your approval before making any changes, giving you more control over the process.

Enter the following prompt in Claude Code:

```text
I want to build an Adobe App Builder extension that extends the checkout with
shipping date/time estimates taken from an external API described in
@docs/SHIPPING_ESTIMATES.md.

Shoppers should see estimated delivery dates alongside shipping method
options when selecting a shipping method at checkout. The same information
should also be available on the product details page.

In order to implement this feature we will use the skills in this workspace
for backend code, and a separate workspace with storefront skills. Please be
only concerned about backend skills and be mindful to create an API_SPEC to
hand work over to the storefront skills.

Platform: Adobe Commerce SaaS. No tests requested.

STOP and ask me any clarifying questions you have about the requirements
before you do any work.
```

> **Tip:** Referencing the API contract file (`@docs/SHIPPING_ESTIMATES.md`) in the prompt gives the agent concrete context about the third-party API — endpoint, auth, required fields, response shape, and error codes. The agent uses this to design the BFF action, shared HTTP client, and Admin UI configuration fields. Telling the agent to STOP and ask questions triggers the guided workflow.

### Step 2: Answer the agent's questions

The agent returns with a series of clarifying questions covering topics such as target environment (PaaS vs SaaS), scope (standalone BFF action, webhook enrichment, or both), origin address source, caching strategy, and testing preference. The following example shows typical questions and answers. Your agent may ask different questions, but the topics are generally the same.

**Example agent questions:**

1. **Target environment** — Are you building for PaaS (on-premise) or SaaS (Adobe Commerce as a Cloud Service)?
2. **Scope** — Should this be a standalone BFF action (storefront calls it directly), webhook enrichment (extend shipping methods at checkout), or both?
3. **Admin configurability** — Should settings like API URL, API key, and origin address be configurable via the Commerce Admin, or stored in `.env`?
4. **Origin address** — Where does the ship-from (warehouse) address come from? Should it be a static configuration or dynamically resolved?
5. **Caching** — Should delivery estimates be cached on the server side to reduce calls to the external API? If so, what TTL?

**Example answers:**

```text
Clarifications:
1. Let's build for SaaS
2. Let's do this:
   (A) Can the PDP/cart call directly the 3rd party API - or are there any
       benefits of wrapping this call with a runtime action?
   (B) Let's use the shipping-methods webhook
3. Can we make this configurable via Adobe Commerce Admin UI. Let's use a
   SPA that uses Admin UI SDK to integrate with the admin, and since we
   are adding this config screen, let's make configurable anything else
   that makes sense to avoid redeployments when changing settings
```

> **Tip:** Asking the agent whether the storefront should call the third-party API directly or go through a runtime action triggers a useful architectural discussion. The agent explains the benefits of the BFF (Backend-for-Frontend) pattern: the API key stays server-side, CORS is handled, caching is centralized, and you get vendor abstraction. Asking for Admin UI configurability pushes the agent to store all settings in `aio-lib-state` instead of `.env`, eliminating redeployments when changing settings.

> **Note:** Your agent may ask different questions. Use these answers as guidance for steering the agent toward the same functional outcome: a BFF action for storefront calls, a shipping-methods webhook for checkout enrichment, and an Admin UI config page that stores settings in `aio-lib-state`.

### Step 3: Review requirements and architecture

The agent generates requirements and architecture documents for you to review. Verify that the requirements match the answers you provided and that the architecture covers:

- A **BFF action** (`delivery-estimates`) — A standalone web action that the storefront calls from PDP and cart pages. It reads configuration from `aio-lib-state`, calls the external delivery estimate API, and returns formatted estimates.
- A **webhook action** (`shipping-methods`) — Enriches shipping rates with delivery dates in `additional_data` during checkout. Uses the `plugin.out_of_process_shipping_methods.api.shipping_rate_repository.get_rates` webhook method.
- An **Admin config action** (`delivery-estimates-config`) — CRUD for configuration (API URL, API key, origin address, carriers, cache TTL) stored in `aio-lib-state`.
- **Shared libraries** — An HTTP client for the external API and a config module for reading/writing `aio-lib-state`.

> **Note:** AI agents are non-deterministic and their behaviors differ depending on the model and coding agent. You may get a different set of questions that produce a different set of requirements and architecture. If so, try to steer the agent in a direction such that the implementation closely matches what is presented in this workbook before proceeding.

### Step 4: Select an implementation plan

The agent gives you the option of creating a detailed implementation plan or doing a direct implementation.

- If you want a reviewable plan that you can execute in phases with more control, select the first option.
- If you want the agent to do the full implementation with minimal intervention, select the second option.

### Step 5: Clean up and deploy

Once the agent completes the implementation, it proceeds to cleanup. Since only the Shipping domain is in use, the agent removes unused scaffolding:

- Payment actions and config (`validate-payment/`, `filter-payment/`, `payment-methods.yaml`)
- Tax actions and config (`collect-taxes/`, `collect-adjustment-taxes/`, `tax-integrations.yaml`)
- Events actions and config (`commerce-events/`, `3rd-party-events/`, `events.config.yaml`)
- Generic scaffolding (`generic/`)
- Admin UI SPA components from other domains (e.g. tax-related pages and hooks)
- Unused scripts, test files, and environment variables

> **Tip:** Ask the agent to also check the Admin UI SPA for leftovers from other domains. The Tax Classes page and its hooks may still be present from the starter kit scaffolding and need to be removed.

After cleanup, deploy the extension. The `.env` file and workspace connection were already configured by `app-setup`, so you can proceed directly:

```bash
# 1. Sync OAuth credentials from workspace
npm run sync-oauth-credentials

# 2. Deploy the extension
aio app deploy

# 3. Register shipping carriers in Commerce
npm run create-shipping-carriers
```

### Step 6: Configure webhook and Admin UI

After deploying, configure the shipping webhook. The agent can create a script to subscribe programmatically:

```bash
npm run subscribe-webhook
```

This subscribes the webhook with the following settings:


| Field          | Value                                                                           |
| -------------- | ------------------------------------------------------------------------------- |
| Webhook Method | `plugin.out_of_process_shipping_methods.api.shipping_rate_repository.get_rates` |
| Webhook Type   | `after`                                                                         |
| Required       | Optional (allows fallback to default shipping)                                  |
| Timeout        | 5000ms                                                                          |


> **Note:** For SaaS, the webhook method name drops `magento.` from the path. PaaS uses `plugin.magento.out_of_process_shipping_methods...` while SaaS uses `plugin.out_of_process_shipping_methods...`.

Next, configure the Admin UI:

1. Enable the **Admin UI SDK** (**Stores > Settings > Configuration > Adobe Services > Admin UI SDK > Enable > Yes**).
2. Configure extensions — select your App Builder workspace and extension.
3. Click **Refresh registrations**.
4. Navigate to **Apps > Delivery Estimates** in the Admin sidebar.
5. Fill in the configuration. Refer to `SHIPPING_ESTIMATES.md` for the API URL and key:
  - **Enable** the feature
  - **API URL** and **API Key** (from `SHIPPING_ESTIMATES.md`)
  - **Origin address** (your warehouse location)
  - **Default carriers** and **service levels**
  - **Cache TTL**
  - **Carrier code mapping** (maps Commerce carrier codes to API carrier codes)

### Step 7: Test the extension

Test the delivery estimates BFF action directly:

```bash
curl -s -X POST \
  -H "Content-Type: application/json" \
  -d '{"destination": {"country_code": "US", "postal_code": "10001", "city": "New York"}}' \
  "https://<your-runtime-url>/api/v1/web/commerce-checkout-starter-kit/delivery-estimates" | jq .
```

The response should include an `estimates` array and a `best_estimation` object with delivery dates, transit days, and cutoff times.

### Create the service contract

Now that the backend is complete, ask the agent to create a service contract for the storefront work:

```text
Can you produce a spec, let's call it STOREFRONT_API_SPEC so I can use it
in the storefront workspace with the corresponding agent. Also give me a
prompt that I could use in that workspace.
```

The agent produces `docs/STOREFRONT_API_SPEC.md` with the full BFF endpoint contract (request/response format, example payloads, error handling) and a ready-to-use prompt for the storefront workspace. Copy this file into your storefront project before starting the storefront dev steps.

> **Tip:** Having the agent generate both a service contract **and** a prompt for the other workspace ensures a clean handoff between the backend and storefront teams (or agents). The storefront agent can start working immediately without needing to ask questions about the API.

---

## Part 2: Storefront Integration (Edge Delivery Services)

This section guides you through implementing the storefront portion of the delivery estimates extension using Edge Delivery Services and AI-assisted development tools. You add delivery date estimates to the PDP, cart page, and checkout page.

> **Note:** The prompts provided are starting points. Although you can use them without modification, consider having a natural conversation with the agent. When working with AI-assisted development tools, there are always natural variations in the code and responses generated by the agent. If you encounter any issues with your code, ask the agent to help you debug it.

### Storefront setup

Set up the storefront project using `app-setup`:

```bash
aio commerce extensibility app-setup
```

When prompted:

1. **Select the starter kit** — Choose **Storefront (AEM Boilerplate Commerce)**.
2. **Enter a folder name** — Use `storefront`.
3. **Select your coding agent** — Choose **Claude Code**.
4. **Select your organization, project, and workspace** — Use the same seat-number project as Part 1.

After the command completes, copy the `STOREFRONT_API_SPEC.md` file (generated in Part 1) into your storefront project:

```bash
cp extension/docs/STOREFRONT_API_SPEC.md storefront/docs/STOREFRONT_API_SPEC.md
```

Save the Claude Code configuration to `.claude/settings.local.json` in the `storefront` project directory (same configuration as the extension project). Then start Claude Code:

```bash
cd storefront
claude
```

### Step 1: Validate the environment

Open your `config.json` file and verify that the values for `commerce-core-endpoint` and `commerce-endpoint` point to your Adobe Commerce as a Cloud Service GraphQL endpoint (provided to you for this lab).

```json
{
  "commerce-core-endpoint": "https://na1-sandbox.api.commerce.adobe.com/<your-instance-id>/graphql",
  "commerce-endpoint": "https://na1-sandbox.api.commerce.adobe.com/<your-instance-id>/graphql"
}
```

### Step 2: Provide the initial prompt

With the service contract already in your project, prompt the agent to implement the storefront integration. Before entering the prompt, switch Claude Code to **plan mode** by pressing `shift+tab`. In plan mode, the agent creates an implementation plan and waits for your approval before making any changes.

```text
I need to implement delivery date estimates on the storefront for an Adobe
Commerce (SaaS) store using Edge Delivery Services / storefront dropins.
The backend is already built and deployed as an App Builder extension.

The full integration contract is in docs/STOREFRONT_API_SPEC.md — please
read it first. It covers two integration points:

PDP and Cart pages — Call the delivery-estimates BFF action (HTTP POST) to
fetch estimates for a destination and display the best delivery date.

Checkout shipping step — Delivery dates are already injected into each
shipping method's additional_data by a webhook. No API call needed — just
read additional_data from the shipping methods and display the delivery date
next to each option.

Requirements:
- Show "Get it by [date]" on PDP using best_estimation.delivery_date
- Show a delivery date range on the cart page using
  delivery_date / safe_delivery_date
- Show delivery dates next to each shipping method at checkout, reading
  from additional_data
- Show "Order within X hours" countdown using cutoff_datetime_utc where
  appropriate
- Cache estimates client-side in sessionStorage to avoid redundant calls
- Never block the purchase flow — if estimates are unavailable, hide the
  UI silently

STOP and ask me any clarifying questions you have about the requirements
before you do any work.
```

> **Tip:** The prompt is detailed because the full API contract is already available from the backend agent. By referencing `@docs/STOREFRONT_API_SPEC.md`, the agent knows the exact endpoint URL, request/response format, and error handling. The explicit requirements list prevents the agent from inventing scope. Requesting plan mode triggers the phased workflow.

### Step 3: Answer clarifying questions

The agent returns with questions about authentication scope, checkout approach, and styling. The following example shows typical questions and answers.

**Example agent questions:**

1. **Anonymous vs logged-in users** — Should PDP/Cart estimates show for all shoppers or only authenticated ones?
2. **Checkout approach** — The ShippingMethods drop-in container does not expose `additional_data`, so the agent proposes two options:
  - **Option A:** Call the BFF at checkout and DOM-inject delivery dates (simpler, consistent with PDP/Cart)
  - **Option B:** Extend the checkout GraphQL fragment via `overrideGQLOperations` to include `additional_data`
3. **Styling** — Emojis vs existing design tokens

**Example answers:**

```text
1 & 2. Is it possible to implement only for users logged in?
       Does it make sense?
3. Let's do A if feasible
4. Use anything that matches the current styling
```

> **Tip:** Showing estimates only for logged-in shoppers is a pragmatic choice — the agent can use the shopper's default shipping address automatically (via GraphQL), so no zip code input is needed. Anonymous shoppers on PDP and Cart would require entering a postal code, which adds friction. At checkout, all shoppers see delivery dates because the shipping address has already been entered.

> **Note:** Your agent may ask different questions. Use these answers as guidance:
>
> - PDP and Cart estimates should show only for logged-in shoppers (no zip code input needed).
> - For checkout, use Option A (BFF call + DOM injection) for simplicity.
> - Use existing design tokens for styling.

### Step 4: Review requirements and architecture

The agent designs a shared module architecture. Verify that it covers:


| Component                       | Purpose                                                                                                                                      |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/delivery-estimates.js` | Shared module — BFF client, caching (sessionStorage, 30-min TTL), date formatting, countdown logic, customer address lookup, carrier mapping |
| PDP integration                 | Shows "Get it by [date]" with optional countdown between price and description                                                               |
| Cart integration                | Shows date range ("Thu, Mar 12 – Fri, Mar 13") in right column above order summary                                                           |
| Checkout integration            | Calls BFF when shipping step is active, DOM-injects delivery dates via `MutationObserver`                                                    |


Key design decisions to verify:

- All BFF calls are non-blocking — pages render first, estimates appear asynchronously.
- All failures are silent — `console.debug` only, no shopper-facing errors.
- `CARRIER_MAP` maps Commerce carrier codes (DPS, Fedex) to BFF carrier codes (standard, express).
- Dynamic `import()` keeps the delivery module out of the critical rendering path.

> **Note:** AI agents are non-deterministic and their behaviors differ depending on the model and coding agent. You may get a different set of questions that produce a different set of requirements and architecture. If so, try to steer the agent in a direction such that the implementation closely matches what is presented in this workbook before proceeding.

### Step 5: Select an implementation plan

The agent gives you the option of creating a detailed implementation plan or doing a direct implementation.

- If you want a reviewable plan that you can execute in phases with more control, select the first option.
- If you want the agent to do the full implementation with minimal intervention, select the second option.

During implementation, the agent creates and modifies the following files:

**New file:**

- `scripts/delivery-estimates.js` — Shared module with `fetchDeliveryEstimates()`, `getCustomerShippingAddress()`, `formatDeliveryDate()`, `buildCountdownText()`, `findEstimateForCarrier()`

**Modified files:**

- `blocks/product-details/product-details.js` + `.css` — Delivery estimate div in the right column, async fetch after main render
- `blocks/commerce-cart/commerce-cart.js` + `.css` — Delivery estimate div above order summary
- `blocks/commerce-checkout/commerce-checkout.js`, `containers.js`, `.css` — `MutationObserver`-based DOM injection for shipping method labels

Watch the code being generated and ask questions or redirect the agent as needed.

### Step 6: Start the server and test

After the agent completes the implementation, start the development server and test the delivery estimates.

1. Start the local development server:
  ```bash
   npm run start
  ```
2. In a browser, log in to your shopper account. Delivery estimates on PDP and Cart require an authenticated session with a saved default shipping address.
3. Navigate to a product page. Verify the following results:

  | Page     | Expected result                                              | Auth required                    |
  | -------- | ------------------------------------------------------------ | -------------------------------- |
  | PDP      | "Get it by Thursday, March 12" with optional countdown       | Yes (logged-in only)             |
  | Cart     | "Estimated delivery: Thu, Mar 12 – Fri, Mar 13"              | Yes (logged-in only)             |
  | Checkout | "Estimated delivery: Thursday, March 12" per shipping method | No (address entered at checkout) |


> **Note:** Shipping methods without a matching carrier (for example, Flat Rate) show no estimate. This is by design — only carriers mapped in `CARRIER_MAP` get delivery dates.

You can do manual testing or ask the agent to use its browser capabilities to test for you:

```text
run through browser testing. use the following product page
'http://localhost:3000/products/<product-slug>/<sku>'
```

### Step 7: Clean up

If you want to skip testing or after finishing testing, the agent asks if you want to proceed to cleanup. After you agree or tell the agent to clean up, the agent archives any documentation artifacts produced during implementation.

---

## Troubleshooting

Use the following tips if you encounter issues during the lab.

### Backend (App Builder)


| Symptom                                                                                                                       | Cause                                                                                                                                                                      | Fix                                                                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin UI config action returns `400 Bad Request` with "Request defines parameters that are not allowed (reserved properties)" | The frontend hook is sending `__ow_method` in the request body. Properties prefixed with `__ow_` are reserved by OpenWhisk and rejected when the action has `final: true`. | Send a custom `method` property instead of `__ow_method`. The backend action reads `params.method` first, then falls back to `params.__ow_method` (which Runtime provides automatically). |
| `aio app deploy` fails with "maxVersion is required in productDependencies"                                                   | The CLI validation requires both `minVersion` and `maxVersion` in `app.config.yaml` product dependencies.                                                                  | Add a `maxVersion` value to each `productDependencies` entry in `app.config.yaml`.                                                                                                        |
| Deployment command fails                                                                                                      | OAuth credentials not synced before deploy.                                                                                                                                | Run `npm run sync-oauth-credentials` before `aio app deploy`. The `.env` file and workspace connection are handled by `app-setup`, but OAuth sync must be run separately.                 |
| Delivery estimate API returns 400 with validation errors                                                                      | Missing required fields in the request. The API requires all fields (see `SHIPPING_ESTIMATES.md`).                                                                         | Ensure the BFF action constructs a complete request body with all required fields populated from Admin UI config (origin) and the incoming request (destination).                         |
| Delivery estimate API returns 401                                                                                             | Missing `Authorization` header in the request to the dummy API.                                                                                                            | Ensure the BFF action includes the `Authorization: Bearer <API_KEY>` header when calling the external API. The API key should be read from `aio-lib-state` config.                        |
| Delivery estimate API returns 403                                                                                             | Invalid API key.                                                                                                                                                           | Verify the API key in the Admin UI configuration matches the key in `SHIPPING_ESTIMATES.md`.                                                                                              |


### Storefront (Edge Delivery Services)


| Symptom                                                    | Cause                                                                                                                                       | Fix                                                                                                                                                                    |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PDP delivery estimate not appearing for logged-in shoppers | The PDP block does not initialize the `account` drop-in, so `getCustomerAddress()` fails silently and no estimate is fetched.               | Use `CORE_FETCH_GRAPHQL.fetchGraphQl()` directly to query shopper addresses instead of relying on the account drop-in API. This works on any page.                     |
| PDP still not showing after GraphQL fix                    | Typo in method name: `CORE_FETCH_GRAPHQL.fetch()` was used instead of `CORE_FETCH_GRAPHQL.fetchGraphQl()`.                                  | Use the correct method name: `fetchGraphQl` (capital Q, lowercase l).                                                                                                  |
| Checkout delivery dates not appearing on first load        | The `checkout/updated` event listener was registered after `checkout/initialized` had already fired, so the initial data was missed.        | Add a `checkout/initialized` listener with `{ eager: true }` to catch events emitted before registration. Keep the `checkout/updated` listener for subsequent changes. |
| Cart delivery estimate not appearing                       | `block.appendChild(fragment)` moves all children out of the fragment, so `fragment.querySelector('.cart__delivery-estimate')` returns null. | Query from `block` instead of `fragment` after the append operation.                                                                                                   |
| Flat Rate shipping shows no delivery date at checkout      | By design — `CARRIER_MAP` only maps DPS to standard and Fedex to express. Flat Rate has no corresponding carrier in the external API.       | Not a bug. To add estimates for other carriers, extend the `CARRIER_MAP` in `scripts/delivery-estimates.js` and configure the carrier in the backend extension.        |


### Commerce SaaS sandbox


| Symptom                                 | Cause                                                                                                                                                                   | Fix                                                                                                                                                   |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Webhook returns `429 Too Many Requests` | App Builder workspace is in debug mode, which has strict per-minute rate limits. Commerce recalculates shipping rates frequently during checkout, exhausting the quota. | Deploy to a Production workspace (`aio app use` to switch, then `aio app deploy`). Production workspaces do not have debug rate limits.               |
| Webhook soft timeout warning (>1000ms)  | The shipping-methods webhook action took longer than the Commerce 1000ms soft timeout.                                                                                  | Enable server-side caching in `aio-lib-state` more aggressively, or increase the webhook timeout in Commerce Admin (Commerce Webhooks configuration). |


---

## Recap

Here is a summary of the topics covered in this lab:

- **BFF pattern:** Building a backend-for-frontend action that wraps the external API, keeps credentials server-side, and centralizes caching.
- **Webhook enrichment:** Extending the shipping-methods webhook to inject delivery dates into each shipping option at checkout.
- **Admin UI configurability:** Adding a configuration page using the Admin UI SDK so merchants can manage API settings, origin address, and carrier mappings without redeployment.
- **Service contracts:** Creating API contracts that bridge backend extensions and storefront implementations.
- **Storefront integration:** Displaying delivery estimates on PDP ("Get it by"), cart (date range), and checkout (per shipping method) using a shared client module.
- **Non-blocking UX:** Ensuring delivery estimates never block the purchase flow — pages render first and estimates appear asynchronously.

---

## Next steps

Use the following suggestions to extend your delivery estimates service:

- **Connect a real carrier API:** Replace the dummy API with a live shipping API such as UPS, FedEx, or USPS by changing the Service URL and API key in the Admin UI.
- **Support anonymous shoppers:** Add a postal code input on PDP and cart pages so shoppers who are not logged in can also see delivery estimates.
- **Extend carrier mappings:** Add more carrier codes to `CARRIER_MAP` to display delivery dates for additional shipping methods.
- **Add server-side caching:** Implement `aio-lib-state` caching in the BFF action to reduce calls to the external API for repeated origin/destination pairs.
- **Show estimates in order confirmation:** Display the estimated delivery date on the order confirmation page and in transactional emails.

