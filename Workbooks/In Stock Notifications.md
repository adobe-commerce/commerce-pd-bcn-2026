# In-Stock Notification Extension — Lab Workbook

This workbook guides you through building an in-stock notification extension for Adobe Commerce as a Cloud Service using Adobe App Builder, Edge Delivery Services, and AI-assisted development tools. The extension integrates with an external Stock Notifications API and exposes REST endpoints that the storefront calls to manage subscriptions. When a product comes back in stock, the extension detects the change through Commerce events and a scheduled fallback, then triggers the external API to notify subscribers.

You build two parts:

- **App Builder extension** — A middleware layer that proxies subscription management requests to the external Stock Notifications API, handles server-side authentication, listens for Commerce inventory events, and runs a scheduled stock-check action as a fallback.
- **Storefront integration** — A subscription form on the product detail page (PDP) that appears only when the selected product or variant is out of stock, allowing shoppers to subscribe for back-in-stock notifications.

> **Note:** AI agents are non-deterministic. The prompts, questions, and outputs in this workbook are examples. Your agent may produce different questions, requirements, or architecture proposals. Use the examples to steer the agent toward a similar outcome.

---

## Provided artifacts

Each participant is assigned a **seat number** (01–35). Use your seat number to identify the Dev Console project and ACCS instance that belong to you:

| Resource | Naming convention | Example (seat 99) |
|----------|-------------------|--------------------|
| Dev Console project | `PD 26 BCN XX` | `PD 26 BCN 99` |
| ACCS instance | `PDBCNXX` | `PDBCN99` |
| Adobe I/O email | `pd-bcn-XX@adobeeventlab.com` | `pd-bcn-99@adobeeventlab.com` |

The following artifacts are provided to you for this lab. You do not need to create them yourself.

| Artifact | Description |
|----------|-------------|
| **Adobe Developer Console project** | A pre-configured App Builder project (`PD 26 BCN XX`) with the required APIs and Runtime enabled. |
| **Adobe Commerce as a Cloud Service instance** | A sandbox instance (`PDBCNXX`) with product data and shopper accounts. |
| **Storefront content space** | A pre-configured da.live content space connected to your Commerce instance. |
| **`STOCK_NOTIFICATIONS.md`** | The API contract for the external Stock Notifications service, including endpoint definitions, request/response shapes, authentication, and error reference. |
| **`pd-bcn-setup.sh`** | A setup script that validates prerequisites and installs CLI tooling. |

---

## Solution architecture overview

> **Note:** The extension is built with an AI-assisted workflow, so your code layout and names may differ from what follows. The diagram and table describe the **extension patterns** the exercise targets—those relationships should still be recognizable in your solution.

```mermaid
flowchart TB
  subgraph SF["Storefront (Edge Delivery)"]
    SB["Browser · PDP subscribe form"]
  end
  subgraph AB["App Builder · I/O Runtime"]
    PUB["Public actions · check / subscribe / unsubscribe"]
    CONS["Stock event consumer → back-in-stock pipeline"]
    SCH["Scheduled action · ~15 min"]
  end
  subgraph COMM["Adobe Commerce (ACCS)"]
    CORE["Core · inventory"]
    EMIT["Observer event · cataloginventory_stock_item_save_commit_after"]
  end
  subgraph TP["3rd-party system"]
    NAPI["Stock Notifications API"]
  end

  SB -->|"HTTPS"| PUB
  PUB -->|"HTTPS · proxy + server auth"| NAPI

  CORE --> EMIT
  EMIT -->|"Adobe I/O Events"| CONS
  CONS -->|"REST · OAuth · inventory / SKU resolution"| CORE
  CONS -->|"HTTPS · notify"| NAPI

  SCH -->|"REST · OAuth · stock check per tracked SKU"| CORE
  SCH -->|"HTTPS · notify when back in stock"| NAPI
```

| Pattern | In this solution |
|-----------|------------------|
| **BFF (App Builder)** | Public check / subscribe / unsubscribe → Stock Notifications API; auth server-side. |
| **Events** | Stock observer → I/O Events → consumer / back-in-stock pipeline. |
| **Scheduled action (App Builder)** | Periodic Runtime job re-checks stock for tracked SKUs; complements events. |
| **Webhooks** | None |
| **App Builder → Commerce** | REST from consumer and scheduler; event provider and subscriptions in Commerce. |

---

## Setup

### Prerequisites

- **Claude Code CLI** — [Claude Code](https://docs.anthropic.com/en/docs/claude-code) is required and must be installed separately. It is not included in the setup script or the `app-setup` command. The configuration file is provided in this workbook; the API key will be distributed during the lab.
- **Node.js 22**, npm 9+, and **Git** — Validated by the setup script in Step 1.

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

### Step 3: Set up the Integration Starter Kit

The `aio commerce extensibility app-setup` command handles the entire project setup in one step. It prompts you to select a starter kit, project directory name, and coding agent, lets you select your organization, project, and workspace, then clones the starter kit, connects the local workspace to the Dev Console workspace, configures `.env` with the necessary fields, subscribes to required services, installs AI coding tools, and runs `npm install`.

Run the command from the root of your cloned lab repository (the folder that contains `pd-bcn-setup.sh`):

```bash
cd commerce-pd-bcn-2026
aio commerce extensibility app-setup
```

When prompted:

1. **Select the starter kit** — Choose **Integration Starter Kit**.
2. **Enter a folder name** — Use `extension`.
3. **Select your coding agent** — Choose **Claude Code**.
4. **Select your organization, project, and workspace** — Select **Adobe Commerce Labs** IMS Org, then the Dev Console project that matches your seat number (e.g. **PD 26 BCN 99**), and **Stage** as the workspace.
5. **Select your Commerce instance** — Choose the instance that matches your seat number (e.g. seat **99** → **PDBCN99**).
6. **Enter the event prefix for your workspace** — Use the fixed pattern `pdbcnXX_<workspace>`: your two-digit seat number as `XX`, then an underscore, then the workspace name in lowercase (must match the workspace you chose above). For example, seat **99** on **Stage** → `pdbcn99_stage`. Use only letters, numbers, and underscores.

After the command completes, rename `AGENTS.md` to `CLAUDE.md` in the project directory so Claude Code can use it as its instructions file:

```bash
mv extension/AGENTS.md extension/CLAUDE.md
```

> **Windows:** `move extension\AGENTS.md extension\CLAUDE.md`

The starter kit does not create `.claude` under `extension` — create that directory first if it does not exist. If `settings.local.json` is not at `extension/.claude/settings.local.json`, Claude Code may not load the Foundry settings and can prompt for a login method instead.

```bash
mkdir -p extension/.claude
```

> **Windows:** `mkdir extension\.claude`

Save the following configuration to `extension/.claude/settings.local.json`:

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

### Step 4: Copy the API contract into your project

Copy the provided `STOCK_NOTIFICATIONS.md` file into your extension project so the agent can reference it:

```bash
cp API_Contracts/STOCK_NOTIFICATIONS.md extension/docs/STOCK_NOTIFICATIONS.md
```

> **Windows:** `copy API_Contracts\STOCK_NOTIFICATIONS.md extension\docs\STOCK_NOTIFICATIONS.md`

### Step 5: Verify the API is reachable

Refer to `STOCK_NOTIFICATIONS.md` for the full API contract, authentication details, and example requests. Run a quick test to confirm connectivity:

```bash
curl "https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/stock-notifications/ADB153?email=test@example.com" \
  -H "Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9"
```

You should receive a JSON response with `"success": true` and a `result` object showing the subscription status for that SKU and email. If you get a 401 or 403, check that the `Authorization` header matches the key in `STOCK_NOTIFICATIONS.md`.

---

## Extension development

This section guides you through developing the App Builder middleware for the in-stock notification extension. The extension proxies subscription requests to the external Stock Notifications API (handling authentication server-side) and detects when products come back in stock through Commerce events and a scheduled fallback.

### Step 0: Start Claude Code in the project directory

```bash
cd extension
claude
```

When prompted:

- **Workspace access** — Reply **Yes, I trust this folder** when Claude CLI asks for access to the workspace.
- **MCP** — When prompted about the **commerce-extensibility** MCP defined in `.mcp.json`, select **2. Use this MCP server**.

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

Give the agent the API contract for context and prompt it to begin. Telling the agent to stop and ask questions helps you steer the implementation early.

Enter the following prompt in Claude Code:

```text
I want to build an Adobe Commerce as a Cloud Service extension that acts as a
middleware for in-stock notifications.

Analyze @docs/STOCK_NOTIFICATIONS.md for the complete API contract of the
external notification service. Build an App Builder extension that:

1. Proxies subscription management requests from an Edge Delivery Services
   storefront to this external API (check status, subscribe, unsubscribe)
2. Handles authentication to the external API using the Bearer token stored
   in the .env file so the storefront does not need to authenticate directly
3. Exposes public (unauthenticated) web actions that the storefront can call
   directly
4. Listens for Commerce inventory events to detect when products come back
   in stock, then calls the external API's notify endpoint
5. Runs a scheduled action as a fallback to check stock status via Commerce
   API and trigger notifications for restocked products

STOP and ask me any clarifying questions you have about the requirements
before you do any work.
```

> **Tip:** Referencing the API contract file (`@docs/STOCK_NOTIFICATIONS.md`) in the prompt gives the agent concrete context about the external API — endpoints, auth, required fields, response shapes, and error codes. The agent uses this to design the proxy actions and event handlers. Telling the agent to STOP and ask questions triggers the guided workflow.

### Step 2: Answer the agent's questions

The agent returns with a series of questions it needs to answer before it can start forming a solution. The following example shows typical questions and answers. Your agent may ask different questions, but the topics are generally the same.

> **Tip:** If you are unsure how to answer every question or you are short on time, you can tell the agent something like the following:
>
> ```text
> Answer these questions yourself using your best judgement. This is just a PoC, the simpler the better.
> ```

**Example agent questions:**

1. **REST API — host and consumers** — Should the proxy REST API be part of this App Builder app (web actions on Adobe I/O Runtime) that storefronts call? Who calls it (EDS Storefront, custom/headless storefront, or both)? Do you need CORS or public (unauthenticated) access?
1. **Endpoint coverage** — Should the extension expose all endpoints from the contract (check status, subscribe, unsubscribe, notify), or only a subset? Should the notify endpoint be public or restricted to event/scheduled triggers only?
1. **Authentication storage** — Should the API key for the external service be stored in the `.env` file as an action parameter?
1. **Back-in-stock detection — event** — Which Commerce event should trigger the back-in-stock handler? How should the handler determine which SKU came back in stock from the event payload?
1. **Back-in-stock detection — scheduled** — How frequently should the scheduled action run? Should it check all known SKUs or maintain a watchlist?
1. **Notification behavior** — After the external API sends notifications, should the extension do anything else (log the result, update local state, retry failures)?

**Example answers:**

```text
1. The proxy REST API should be part of this App Builder app. It will be called
   by the EDS Storefront. No authentication — public access for the storefront-
   facing endpoints (check status, subscribe, unsubscribe).
2. Expose check status, subscribe, and unsubscribe to the storefront. The notify
   endpoint should only be called internally by the event handler and scheduled
   action — do not expose it publicly.
3. Yes, store the API key in the .env file as an action parameter. The extension
   handles auth so the storefront doesn't need to.
4. Research and use the best Commerce inventory or product event available.
   Extract the SKU from the event payload.
5. Run the scheduled action every 15 minutes. Check SKUs that have active
   subscriptions.
6. Log the notification result so it can be audited in the Adobe Developer
   Console. No retries for now.
```

> **Note:** Your agent may ask different questions. Use these answers as guidance for steering the agent toward the same functional outcome: a public proxy for subscription management, server-side auth, event-driven and scheduled back-in-stock detection, and log-based auditing.

### Step 3: Review requirements and architecture

The agent generates requirements and architecture documents for you to review. Verify that the requirements match the answers you provided and that the architecture covers:

- **Proxy actions** for subscription management — public web actions that forward requests to the external Stock Notifications API with the Bearer token attached
- **An event-driven back-in-stock handler** triggered by Commerce inventory events that calls the external API's `/notify` endpoint
- **A scheduled check-stock action** as a fallback that periodically queries Commerce for stock status and triggers notifications for restocked products
- **Server-side authentication** — the extension adds the `Authorization: Bearer` header to all outbound requests to the external API

> **Note:** AI agents are non-deterministic and their behaviors differ depending on the model and coding agent. You may get a different set of questions that produce a different set of requirements and architecture. If so, try to steer the agent in a direction such that the implementation closely matches what is presented in this workbook before proceeding.

### Step 4: Select an implementation plan

The agent gives you the option to create a detailed implementation plan or to complete a direct implementation.

- If you want a reviewable plan that you can execute in phases with more control, select the first option.
- If you want the agent to do the full implementation with minimal intervention, select the second option.

### Step 5: Clean up, deploy, onboard, and subscribe to events

Once the agent completes the implementation, it is advisable to remove any scaffolding code from the Integration Starter Kit that is not required by the requirements we are building. You can ask the agent to do that with a prompt like:

```text
Remove any code from the Integration Starter Kit that is scaffolding or sample code
and not needed for the in-stock notification requirements we implemented.
Keep only what the REQUIREMENTS and our implementation need.
```

Once the cleanup is done (or if you skip it), ask the agent to deploy and configure event handling:

```text
Deploy the extension, register the event provider, and subscribe to Commerce events.
Run aio app deploy, then npm run onboard, then npm run commerce-event-subscribe.
```

> **Note:** The `.env` file and workspace connection were already configured by `app-setup`, so no additional setup is needed before deploying.

**Reference commands:**

```bash
# 1. Deploy the extension
aio app deploy

# 2. Register the event provider with Commerce
npm run onboard

# 3. Subscribe to Commerce events
npm run commerce-event-subscribe
```

Validate the event subscription. Navigate to your Commerce instance and open **System > Event Subscriptions**. You should see a table of event records confirming that the extension is registered to receive inventory events.

> **Note:** The proxy actions that the storefront calls must be public. If the agent set `require-adobe-auth: true` on those actions, ask it to remove it and redeploy. Event handler and scheduled actions should keep their default auth settings.

### Step 6: Test the extension

Ask the agent to test the deployed endpoints directly. The agent can discover the action URLs and run the appropriate curl commands:

```text
Test the stock notification endpoints we just deployed. Check status, subscribe,
and unsubscribe using SKU ADB153 and email test@example.com. Run the curl
commands yourself and verify the responses.
```

> **Note:** The agent discovers the deployed action URLs, generates the correct curl commands, executes them, and validates the responses. If it encounters errors, it will diagnose and fix them — for example, correcting action parameters, adjusting auth settings, or redeploying.

**Test the back-in-stock flow:**

1. From your Commerce instance, edit a product that you have created a subscription for.
2. Set the product stock status to **Out of Stock**.
3. Wait about one minute and toggle the stock status back to **In Stock**.
4. Wait about five minutes for the event to trigger and send to your service.
5. From the Adobe Developer Console, navigate to the App Builder logs section.
6. In the logs, verify that there are entries confirming the event was processed and that the external API's notify endpoint was called for the correct SKU.

> **Tip:** You can ask the agent what to look for in the logs to verify the notification action was successfully triggered. You can also copy and paste the log entries to have the agent do the verification.

After the back-in-stock event processes, checking the subscription status for that SKU should confirm that subscribers were notified through the external service.

### Step 7: Create the service contract

Now that the extension is deployed and tested, ask the agent to create a service contract for the storefront work:

```text
Create an API service contract for the in-stock notification proxy and its
endpoints. Place it in the docs/ folder. Ensure that the service contract is
clear and detailed enough for a frontend developer to implement the storefront
UI integration without needing to ask additional questions about the API. Name
this file OUT_OF_STOCK_NOTIFICATION_CONTRACT.md
```

Copy this file into your storefront project so the storefront agent can reference it.

---

## Connect to the storefront

This section guides you through implementing the storefront portion of the in-stock notification extension using Edge Delivery Services and AI-assisted development tools. You add a subscription form to the product detail page (PDP) that appears only when the selected product or variant is out of stock.

> **Note:** The prompts provided are starting points. Although you can use them without modification, consider having a natural conversation with the agent. When working with AI-assisted development tools, there are always natural variations in the code and responses generated by the agent. If you encounter any issues with your code, ask the agent to help you debug it.

### Storefront setup

Navigate to the folder where the `commerce-pd-bcn-2026` repo was cloned (the parent folder of `extension`). Then set up the storefront project using `app-setup`:

```bash
aio commerce extensibility app-setup
```

When prompted:

1. **Select the starter kit** — Choose **Storefront (AEM Boilerplate Commerce)**.
2. **Enter a folder name** — Use `storefront`.
3. **Select your coding agent** — Choose **Claude Code**.

After the command completes, copy the `OUT_OF_STOCK_NOTIFICATION_CONTRACT.md` file (generated in the extension section) into your storefront project. Create the `storefront/docs` directory if it does not exist:

```bash
mkdir -p storefront/docs
cp extension/docs/OUT_OF_STOCK_NOTIFICATION_CONTRACT.md storefront/docs/OUT_OF_STOCK_NOTIFICATION_CONTRACT.md
```

> **Windows:** `copy extension\docs\OUT_OF_STOCK_NOTIFICATION_CONTRACT.md storefront\docs\OUT_OF_STOCK_NOTIFICATION_CONTRACT.md`

Rename `AGENTS.md` to `CLAUDE.md`:

```bash
mv storefront/AGENTS.md storefront/CLAUDE.md
```

> **Windows:** `move storefront\AGENTS.md storefront\CLAUDE.md`

Create `storefront/.claude` if it does not exist — the starter kit does not create it — then save the configuration below to `storefront/.claude/settings.local.json`. If the file is not in that path, Claude Code may not load the Foundry settings and can prompt for a login method instead.

```bash
mkdir -p storefront/.claude
```

> **Windows:** `mkdir storefront\.claude`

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

Then start Claude Code:

```bash
cd storefront
claude
```

When prompted:

- **Workspace access** — Reply **Yes, I trust this folder** when Claude CLI asks for access to the workspace.
- **MCP** — When prompted about the **commerce-extensibility** MCP defined in `.mcp.json`, select **2. Use this MCP server**.

**Verify context.** In the Claude Code prompt, run `/context` and confirm that the following appear:

1. **CLAUDE.md** under Memory files:

   ```
   Memory files · /memory
   └ CLAUDE.md
   ```

2. **Skills** (Project skills for the storefront):

   ```
   Skills · /skills

   Project
   └ project-manager
   └ researcher
   └ content-modeler
   └ block-developer
   └ dropin-developer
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

### Step 1: Validate the environment

First copy `demo-config.json` to `config.json`:

```bash
cp demo-config.json config.json
```

Open `config.json` and replace the values of `commerce-core-endpoint` and `commerce-endpoint` (under `public.default`) with your Adobe Commerce as a Cloud Service GraphQL endpoint. Replace `<your-instance-id>` with your Commerce instance id:

```json
"commerce-core-endpoint": "https://na1-sandbox.api.commerce.adobe.com/<your-instance-id>/graphql",
"commerce-endpoint": "https://na1-sandbox.api.commerce.adobe.com/<your-instance-id>/graphql",
```

Leave the rest of the file (headers, analytics, plugins) unchanged.

### Step 2: Provide the initial prompt

With the service contract already in your project, prompt the agent to create the UI on the product details page. The prompt includes instructions to use the project manager skill, which triggers a phased planning workflow before implementation.

```text
Analyze @docs/OUT_OF_STOCK_NOTIFICATION_CONTRACT.md. Add a form for subscribing
to a notification for when a product is back in stock. Place this form on the
product details page, underneath the add to cart and wishlist button. The form
only displays when a product is out of stock.

Use the project manager skill to plan this implementation.
```

> **Tip:** Specifically requesting to use the project manager skill triggers the phased workflow that helps you steer the implementation early in the process. This ensures that key assumptions and missing requirements are identified early and gives the agent the opportunity to present you with details and requirements you may not have thought to provide in the original prompt.

### Step 3: Answer planning questions

The agent returns with a series of questions it needs to answer before it can start forming a solution. The following example shows typical questions and answers. Your agent may ask different questions, but the topics are generally the same.

**Example agent questions:**

1. **API base URL** — How should the storefront get the notify-out-of-stock API base URL? Options may include a config block (for example, a table with `out-of-stock-api-base-url`), global placeholders or environment variables, or another approach.
1. **Copy** — Should the implementation use placeholders for success and error messages (for example, for localization), or use static English for this implementation?
1. **After successful subscribe** — Should the form hide and show only "You're subscribed" (A), keep the form visible but disabled with a success message above it (B), or another behavior (C)?
1. **Configurable products** — Should the form visibility be based on the selected variant's `inStock` value, so the form shows when the chosen variant is out of stock?

**Example answers:**

```text
1. Global placeholder with baseurl value from the deployment output
2. Use placeholders with static English fallback
3. B
4. Use selected variant's inStock value
```

> **Note:** Use the runtime URL shown in the deployment output (from `aio app deploy`). The agent may ask different questions. Use these answers as guidance:
>
> - Use a global placeholder for the API base URL so that it can be changed without code modifications.
> - Use placeholders for user-facing copy with static English as the fallback.
> - After a successful subscription, keep the form visible but disabled with a success message above it.
> - For configurable products, use the selected variant's `inStock` value to control form visibility.

### Step 4: Review requirements and architecture

The agent updates the requirements document for you to review. Verify that:

- The form appears only when the product or selected variant is out of stock.
- The form is placed below the add-to-cart and wishlist buttons on the PDP.
- The API integration uses the base URL from a global placeholder.
- Success and error states are handled according to the contract (200, 400, 401, 403).

> **Note:** AI agents are non-deterministic and their behaviors differ depending on the model and coding agent. You may get a different set of questions that produce a different set of requirements and architecture. If so, try to steer the agent in a direction such that the implementation closely matches what is presented in this workbook before proceeding.

During **Phase 2 (Architectural Planning)**, the agent researches documentation and your codebase before proposing an architecture. Expect the agent to:

- Search Commerce documentation for PDP drop-in containers, slots, and event payloads.
- Scan your `blocks` directory and `scripts/initializers/` folder for existing PDP-related code.
- Explore TypeScript definitions for available containers and slot context shapes.

The agent then presents architecture options. Review the plan and instruct the agent to proceed.

### Step 5: Select an implementation plan

The agent gives you the option to create a detailed implementation plan, or to complete a direct implementation.

- If you want a reviewable plan that you can execute in phases with more control, select the first option.
- If you want the agent to do the full implementation with minimal intervention, select the second option.

During **Phase 4 (Implementation)**, the agent generates code based on the chosen architecture. Depending on the approach, the agent uses several specialized skills:

- **Content modeling:** If a new block is needed, the agent designs an author-friendly content structure.
- **Block development:** The agent creates block files following Edge Delivery Services conventions, including JavaScript decoration functions, scoped CSS styles, ARIA labels for accessibility, and loading and error state handling.
- **Drop-in customization:** If the architecture uses slot customization, the agent imports the correct container, uses a verified slot near the product title, and subscribes to product data events for the current SKU.

Watch the code being generated and ask questions or redirect the agent as needed.

### Step 6: Start the server and test

After the agent completes the implementation, start the development server and test the form.

1. Start the local development server:

   ```bash
   npm run start
   ```

2. In a browser, navigate to an out-of-stock product page. For example:

   ```
   http://localhost:3000/products/<out-of-stock-product-slug>/<sku>
   ```

3. Verify that the subscription form appears below the add-to-cart and wishlist buttons.

You can do manual testing or ask the agent to use its browser capabilities to test for you:

```text
Run complete browser testing. Use the following out of stock product
'http://localhost:3000/products/<out-of-stock-product-slug>/<sku>'
```

### Step 7: Clean up

After you skip or complete testing, the agent prompts you to proceed to the final **Cleanup** phase. Upon confirmation, the agent archives all documentation artifacts created during implementation.

---

## Troubleshooting

Use the following tips if you encounter issues during the lab.

### Backend (App Builder)

| Symptom | Cause | Fix |
|---------|-------|-----|
| Proxy returns 401 from the external API | The `Authorization` header is missing from requests the extension sends to the external API. | Verify that the Bearer token from `STOCK_NOTIFICATIONS.md` is stored in your `.env` file and passed as an action parameter. Check that the proxy action includes the `Authorization` header when calling the external API. |
| Proxy returns 403 from the external API | The API key is incorrect. | Verify the API key in your `.env` file matches the value in `STOCK_NOTIFICATIONS.md`. |
| Proxy returns 400 from the external API | Invalid request parameters or missing required fields. | Refer to `STOCK_NOTIFICATIONS.md` for the correct request format and required fields for each endpoint. The proxy must forward `email` and `subscribed` fields in the request body. |
| Deployment command fails | The `.env` file is missing or incomplete. | Re-run `aio commerce extensibility app-setup` if the file is missing. Verify that all required variables (OAuth credentials, Commerce URLs, Stock Notifications API key) are populated. |
| Back-in-stock events do not trigger | Event onboarding or subscription was not completed. | Verify that you ran `npm run onboard` and `npm run commerce-event-subscribe`. Check that `workspace.json` is in the correct location and that the Commerce Events module is enabled. |
| Stock status payload uses unexpected types | Commerce may send `is_in_stock` as a string (`"1"`) instead of a boolean (`true`). | Ask the agent to check the consumer code for strict type comparisons and update it to handle both formats. |

### Storefront (Edge Delivery Services)

| Symptom | Cause | Fix |
|---------|-------|-----|
| Subscription form does not appear on PDP | The form visibility logic is not detecting out-of-stock status correctly. | Verify that the form uses the selected variant's `inStock` value. For configurable products, the form should react to variant selection changes. |
| Form submits but returns an error | The API base URL placeholder is not configured or contains an incorrect URL. | Check the global placeholder value and confirm it matches your deployed App Builder runtime URL. |
| Form shows for in-stock products | The stock status check is using the wrong data source or not updating on variant change. | Ask the agent to verify the event subscription for product data changes and ensure `inStock` is read from the correct payload. |
| Subscription or other extension `fetch` from the storefront fails; console CORS error: `Access-Control-Allow-Origin` has multiple values (`*,*`) | BFF web actions set CORS headers that Adobe I/O Runtime already adds, producing duplicate values the browser rejects. | Open the **`extension`** project in Claude Code, paste the console error into the chat, and ask the agent to remove redundant CORS headers from the affected web actions. Redeploy with `aio app deploy` and retest. |

---

## Recap

Here is a summary of the topics covered in this lab:

- **Extension development:** Describing middleware functionality to an AI agent and generating a working App Builder extension that proxies requests to an external API.
- **API integration:** Using an external API contract (`STOCK_NOTIFICATIONS.md`) to guide AI-assisted implementation with server-side authentication.
- **Event-driven architecture:** Configuring Commerce events and a scheduled action to detect when products come back in stock and trigger notifications through the external API.
- **Local testing and deployment:** Testing the proxy API with `curl` and deploying using the Adobe I/O CLI.
- **Service contracts:** Creating API contracts that bridge backend extensions and storefront implementations.
- **Phased storefront integration:** Working through requirements, architecture, and implementation using AI-assisted skills.
- **Drop-in integration:** Adding a subscription form to the PDP using Adobe Commerce drop-in containers and slots.

---

## Next steps

Use the following suggestions to extend your in-stock notification service:

- **Send real notifications:** Replace the external dummy API with a production notification service such as Adobe Campaign or a third-party provider.
- **Add a subscription management page:** Create a storefront page where shoppers can view and cancel their active subscriptions.
- **Support multi-tenant deployments:** Extend the integration to support multiple Commerce tenants in a single App Builder app.
- **Add rate limiting:** Implement rate limits on the subscription API to prevent abuse.
