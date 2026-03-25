# Product Reviews Extension — Lab Workbook

This workbook guides you through building an extension that allows customers to submit and view product review and question and answer (Q&A) content for storefronts with an Adobe Commerce as a Cloud Service backend using Adobe App Builder and AI-assisted development tools. The extension integrates with an external Product Ratings, Reviews & Q&A API and exposes REST endpoints that the storefront calls to display review and Q&A content on the product detail page (PDP).

You build two parts:

- **App Builder extension** — A middleware layer that connects to the external Product Ratings, Reviews & Q&A API and exposes public REST endpoints for the storefront.
- **Storefront integration** — Product reviews and Q&A in the product details area on the PDP, with forms for shoppers to submit reviews, questions, and answers (implemented as an update to the existing product details block).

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
| **`PRODUCT_RATINGS_AND_REVIEWS.md`** | The API contract for the external Product Ratings, Reviews & Q&A service, including endpoint definitions, request/response shapes, authentication, and error reference. |
| **`pd-bcn-setup.sh`** | A setup script that validates prerequisites and installs CLI tooling. |

---

## Solution architecture overview

> **Note:** The extension is built with an AI-assisted workflow, so your code layout and names may differ from what follows. The diagram and table describe the **extension patterns** the exercise targets—those relationships should still be recognizable in your solution.

```mermaid
flowchart TB
  subgraph SF["Storefront (Edge Delivery)"]
    B["Browser · product details block"]
  end
  subgraph AB["App Builder · I/O Runtime"]
    W["Public web actions · ugc/* proxy"]
  end
  subgraph TP["3rd-party system"]
    UGC["Product UGC API"]
  end
  subgraph COMM["Adobe Commerce (ACCS)"]
    C["GraphQL · catalog / cart"]
  end

  B -->|"HTTPS · fetch reviews and Q&A"| W
  W -->|"HTTPS · Bearer token server-side"| UGC
  B -.->|"HTTPS · GraphQL · PDP product context"| C
```

| Pattern | In this solution |
|-----------|------------------|
| **BFF (App Builder)** | Public web actions → UGC API; Bearer token server-side only. |
| **Events** | None |
| **Webhooks** | None |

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

Copy the provided `PRODUCT_RATINGS_AND_REVIEWS.md` file into your extension project so the agent can reference it:

```bash
cp API_Contracts/PRODUCT_RATINGS_AND_REVIEWS.md extension/docs/PRODUCT_RATINGS_AND_REVIEWS.md
```

> **Windows:** `copy API_Contracts\PRODUCT_RATINGS_AND_REVIEWS.md extension\docs\PRODUCT_RATINGS_AND_REVIEWS.md`

### Step 5: Verify the API is reachable

Refer to `PRODUCT_RATINGS_AND_REVIEWS.md` for the full API contract, authentication details, and example requests. Run a quick test to confirm connectivity:

```bash
curl https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/reviews/ADB153 \
  -H "Authorization: Bearer pdw-bcn-2026-rr-a8f3e1b9"
```

You should receive a JSON response with `"success": true` and a list of reviews for SKU `ADB153`. If you get a 401 or 403, check that the `Authorization` header matches the key in `PRODUCT_RATINGS_AND_REVIEWS.md`.

---

## Extension development

This section guides you through developing an extension to submit and view product review and Q&A content for storefronts with an Adobe Commerce as a Cloud Service backend using AI-assisted development tools. The extension integrates with the external API defined in `PRODUCT_RATINGS_AND_REVIEWS.md` and exposes public REST endpoints that the storefront can call.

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
middleware for product reviews, ratings, and questions/answers.

Analyze @docs/PRODUCT_RATINGS_AND_REVIEWS.md for the complete API contract of
the external service. Build an App Builder extension that:

1. Proxies requests from an Edge Delivery Services storefront to this external API
2. Handles authentication to the external API using the Bearer token stored in the
   .env file so the storefront does not need to authenticate directly
3. Exposes public (unauthenticated) web actions that the storefront can call directly

The storefront should never need to know about or handle the external API authentication.

STOP and ask me any clarifying questions you have about the requirements before
you do any work.
```

> **Tip:** Referencing the API contract file (`@docs/PRODUCT_RATINGS_AND_REVIEWS.md`) in the prompt gives the agent concrete context about the external API — endpoints, auth, required fields, response shapes, and error codes. Telling the agent to STOP and ask questions before proceeding helps you steer the implementation early in the process. This ensures key assumptions and missing requirements are identified early and is required to initiate the guided workflow in this workbook.

### Step 2: Answer the agent's questions

The agent returns with a series of questions it needs to answer before it can start forming a solution. The following example shows typical questions and answers. Your agent may ask different questions, but the topics are generally the same.

> **Tip:** If you are unsure how to answer every question or you are short on time, you can tell the agent something like the following:
>
> ```text
> Answer these questions yourself using your best judgement. This is just a PoC, the simpler the better.
> ```

**Example agent questions:**

1. **REST API — host and consumers** — Should the REST API be part of this App Builder app (web actions on Adobe I/O Runtime) that storefronts call? Who calls it (EDS Storefront, custom/headless storefront, or both)? Do you need CORS or public (unauthenticated) access?
2. **Endpoint coverage** — Should the extension expose all endpoints from the contract (reviews, ratings, Q&A, product-ugc summary), or only a subset?
3. **Authentication storage** — Should the API key for the external service be stored in the `.env` file as an action parameter?
4. **Endpoint mapping** — Should the extension expose the same URL paths as the external API, or use different paths?

**Example answers:**

```text
1. The REST API should be part of this App Builder app. It will be called by the
   EDS Storefront. No authentication — public access for both GET and POST.
2. Expose all endpoints from the contract: reviews (GET/POST), ratings (GET/POST),
   questions (GET/POST), answers (POST), and the product-ugc summary.
3. Yes, store the API key in the .env file as an action parameter. The extension
   handles auth so the storefront doesn't need to.
4. Use the same path structure as the external API for consistency.
```

> **Note:** Your agent may ask different questions. Use these answers as guidance for steering the agent toward the same functional outcome: a public REST API that proxies to the external service with server-side authentication.

### Step 3: Review requirements and architecture

The agent generates requirements and architecture documents for you to review. Verify that the requirements match the answers you provided and that the architecture covers:

- Web actions that proxy to the external API endpoints defined in `PRODUCT_RATINGS_AND_REVIEWS.md`
- Server-side authentication using the Bearer token from the API contract
- Public (unauthenticated) endpoints for the storefront to call
- Proper error handling and response forwarding

> **Note:** AI agents are non-deterministic and their behaviors differ depending on the model and coding agent. You may get a different set of questions that produce a different set of requirements and architecture. If so, try to steer the agent in the direction such that the implementation closely matches what is presented in this workbook before proceeding.

### Step 4: Select an implementation plan

The agent gives you the option to create a detailed implementation plan or to complete a direct implementation.

- If you want a reviewable plan that you can execute in phases with more control, select the first option.
- If you want the agent to do the full implementation with minimal intervention, select the second option.

### Step 5: Clean up and deploy

Once the agent completes the implementation, you can deploy straight away. If the agent does not suggest next steps, ask it what you should do next (for example: *What are the next steps to deploy and test this extension?*).

It is advisable to remove any scaffolding code from the Integration Starter Kit that is not required by the requirements we are building. You can ask the agent to do that with a prompt like:

```text
Remove any code from the Integration Starter Kit that is scaffolding or sample code
and not needed for the product reviews, ratings, and Q&A requirements we implemented.
Keep only what the REQUIREMENTS and our implementation need.
```

Once the cleanup is done (or if you skip it), ask the agent to deploy:

```text
Deploy the extension using aio app deploy.
```

> **Note:** The `.env` file and workspace connection were already configured by `app-setup`, so no additional setup is needed before deploying.

**Reference commands:**

```bash
aio app deploy
```

> **Note:** All web actions must be public so the storefront can call them directly. If the agent set `require-adobe-auth: true` on any action, ask it to remove it and redeploy.

### Step 6: Test the extension

Ask the agent to test the deployed endpoints directly. The agent can discover the action URLs and run the appropriate curl commands:

```text
Test the product reviews endpoints we just deployed. Try submitting a review,
posting a question and answer, and fetching reviews and Q&A for SKU ADB153.
Run the curl commands yourself and verify the responses.
```

> **Note:** The agent discovers the deployed action URLs, generates the correct curl commands, executes them, and validates the responses. If it encounters errors, it will diagnose and fix them — for example, correcting action parameters, adjusting auth settings, or redeploying.
>
> Use SKU `ADB153` for a product that has both review and Q&A content, and `ADB152` for a product with no reviews. This data configuration enables testing both populated and empty states in the storefront.

### Step 7: Create the service contract

Now that the extension is deployed and tested, ask the agent to create a single service contract for the storefront work:

```text
Create an API service contract for the product reviews and Q&A proxy endpoints.
The service contract should document the App Builder extension's public API —
the endpoints, request/response formats, and error handling — so a frontend
developer can implement the storefront integration without needing to reference
the external API contract. Name this file PRODUCT_REVIEWS_API_CONTRACT.md
```

---

## Connect to the storefront

This section guides you through implementing the storefront portion of the product reviews and Q&A extension using Edge Delivery Services and AI-assisted development tools. You extend the product details block on the PDP so it displays review and Q&A content, and allows shoppers to submit new content.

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

After the command completes, create `storefront/.claude` if it does not exist — the starter kit does not create it — then save the configuration below to `storefront/.claude/settings.local.json`. If the file is not in that path, Claude Code may not load the Foundry settings and can prompt for a login method instead.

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

Rename `AGENTS.md` to `CLAUDE.md` in the storefront project so Claude Code can use it as its instructions file:

```bash
mv storefront/AGENTS.md storefront/CLAUDE.md
```

> **Windows:** `move storefront\AGENTS.md storefront\CLAUDE.md`

Copy the `PRODUCT_REVIEWS_API_CONTRACT.md` file (generated in Step 7 of the extension section) into your storefront project. Create the `storefront/docs` directory if it does not exist:

```bash
mkdir -p storefront/docs
cp extension/docs/PRODUCT_REVIEWS_API_CONTRACT.md storefront/docs/PRODUCT_REVIEWS_API_CONTRACT.md
```

> **Windows:** `copy extension\docs\PRODUCT_REVIEWS_API_CONTRACT.md storefront\docs\PRODUCT_REVIEWS_API_CONTRACT.md`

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

### Step 2: Provide the initial prompt

With the service contract already in your project, prompt the agent to implement the product review feature. The prompt includes instructions to use the project manager skill, which triggers a phased planning workflow before implementation.

```text
Analyze @docs/PRODUCT_REVIEWS_API_CONTRACT.md and update the product details block
using the API specified in the contract to render a new section with data from that API. The new data should render both reviews and Q&A
content at the bottom of the product detail page, with forms for shoppers to submit reviews,
questions, and answers. Use the project manager skill to plan this implementation. DO NOT create a new content block for this feature, this implementation should be an update to the existing product details block.
```

> **Tip:** Specifically requesting to use the project manager skill triggers the phased workflow that helps you steer the implementation. This ensures key assumptions and missing requirements are identified early in the process.

### Step 3: Answer clarifying questions

The agent returns with a series of questions it needs to answer before it can start forming a solution. The following example shows typical questions and answers. Your agent may ask different questions, but the topics are generally the same.

**Example agent questions:**

1. **API base URL** — How should the storefront get the product-reviews API base URL? Options may include a config block (for example, a table with `apiBaseUrl`), global placeholders, or another approach.
2. **SKU source** — Should the block read the SKU from the PDP context (current product) or from block configuration?
3. **Form behavior** — After a successful submission, should the form hide, show a success message, or remain visible but disabled?

**Example answers:**

```text
1. Block table config with apiBaseUrl (required). Each block instance can point
   to its own deployment.
2. From block table if set; otherwise use getProductSku() so it works on PDP
   without authoring a SKU.
3. Show a success message above the form; keep the form visible but disabled.
```

> **Note:** Replace the placeholder in the block config with your actual App Builder runtime URL (for example, `https://1172492-prodreviewqa135-stage.adobeioruntime.net`).
>
> Your agent may ask different questions. Use these answers as guidance:
>
> - The API base URL should come from the block table so it can be changed without code modifications.
> - SKU from block table if set; otherwise from the current product on the PDP.
> - After a successful submission, show a success message and disable the form.

### Step 4: Review requirements and architecture

The agent updates the requirements document for you to review. Verify that:

- The block renders reviews (with rating, user, date, text) and Q&A (questions with nested answers).
- Forms exist for submitting reviews, questions, and answers.
- Pagination is supported for both review and Q&A content.
- The API integration uses the base URL from the block table.
- Success and error states are handled according to the contract in `PRODUCT_REVIEWS_API_CONTRACT.md`.

> **Note:** AI agents are non-deterministic and their behaviors differ depending on the model and coding agent. You may get a different set of questions that produce a different set of requirements and architecture. If so, try to steer the agent in the direction such that the implementation closely matches what is presented in this workbook before proceeding.

### Step 5: Select an implementation plan

The agent gives you the option to create a detailed implementation plan, or to complete a direct implementation.

- If you want a reviewable plan that you can execute in phases with more control, select the first option.
- If you want the agent to do the full implementation with minimal intervention, select the second option.

During implementation, the agent creates and modifies block files. Watch the code being generated and ask questions or redirect the agent as needed. If the block does not render, ask the agent to analyze the section decoration and block discovery pattern — the block element must be a direct child of the section so the framework can find it.

### Step 6: Start the server and test

Start the development server and test the block.

1. Start the local development server. From the `commerce-pd-bcn-2026` directory:

   ```bash
   cd storefront
   npm run start
   ```

1. In a browser, navigate to a product page that has pre-populated review and Q&A content. For example:

   ```
   http://localhost:3000/products/<product-slug>/ADB153
   ```

1. Verify that the product details block shows reviews and Q&A content, and that the submission forms work.

You can do manual testing or ask the agent to use its browser capabilities to test for you:

```text
Run complete browser testing. Use the following product page
'http://localhost:3000/products/<product-slug>/ADB153'
```

### Step 7: Clean up

After you skip or complete testing, the agent prompts you to proceed to the final **Cleanup** phase. Upon confirmation, the agent archives all documentation artifacts created during implementation.

---

## Troubleshooting

Use the following tips if you encounter issues during the lab.

### Backend (App Builder)

| Symptom | Cause | Fix |
|---------|-------|-----|
| GET or POST returns 401 from the external API | The `Authorization` header is missing from requests your extension sends to the external API. | Verify that the Bearer token from `PRODUCT_RATINGS_AND_REVIEWS.md` is stored in your `.env` file and passed as an action parameter. Check that your action code includes the `Authorization` header when calling the external API. |
| GET or POST returns 403 from the external API | The API key is incorrect. | Verify the API key in your `.env` file matches the value in `PRODUCT_RATINGS_AND_REVIEWS.md`. |
| GET or POST returns 400 from the external API | Invalid request parameters or missing required fields. | Refer to `PRODUCT_RATINGS_AND_REVIEWS.md` for the correct request format and required fields for each endpoint. |
| GET or POST returns 500 "Cannot find module" | The product-reviews actions use `require("../../utils")` or similar paths that escape the package bundle. Those files are not included when the package is deployed. | Make the product-reviews package self-contained. Add shared code inside the package directory (for example, `actions/product-reviews/lib/`) and update all actions to require from `../lib/...` instead of `../../`. |
| Deploy fails with missing `.env` | The `.env` file was not created or is missing required variables. | Re-run `aio commerce extensibility app-setup` if the file is missing. Add the external API key manually after setup if needed. |

### Storefront (Edge Delivery Services)

| Symptom | Cause | Fix |
|---------|-------|-----|
| Reviews/Q&A block fails or shows a message such as "Could not load reviews at this time"; browser console reports CORS blocked with `Access-Control-Allow-Origin` containing multiple values (`*,*`) when `fetch` targets your App Builder URL from `http://localhost:3000` | BFF web actions set CORS response headers (for example `Access-Control-Allow-Origin: *`) that Adobe I/O Runtime already adds. The browser sees duplicate values and rejects the response. | Open the **`extension`** project in Claude Code, paste the browser console error into the chat, and ask the agent to remove redundant CORS headers from the affected web actions. Redeploy with `aio app deploy` and retest the storefront. |
| Block does not render on test page | The block element is nested inside an extra `div`, so after `decorateSections` the block selector (`div.section > div > div`) does not match. | Make the block a direct child of the section. Structure: `section > div.product-review` (or equivalent block class). Avoid `section > div > div.product-review`. |
| Invalid CSS tokens | The block uses design tokens that do not exist in `styles/styles.css` (for example, `--color-error-100`, `--type-detail-font-size`). | Ask the agent to validate tokens against the project's `styles/styles.css` and replace invalid tokens with existing ones (for example, `--color-alert-*`, `--type-details-caption-*`). |

> **Example (console):** `Access to fetch at 'https://…adobeioruntime.net/…/product-ugc/ADB153' from origin 'http://localhost:3000' has been blocked by CORS policy: The 'Access-Control-Allow-Origin' header contains multiple values '*,*'…`

---

## Recap

Here is a summary of the topics covered in this lab:

- **Extension development:** Describing functionality to submit and view product review and Q&A content on a storefront with an Adobe Commerce as a Cloud Service backend to an AI agent and generating a working App Builder extension that integrates with an external API.
- **API integration:** Using an external API contract (`PRODUCT_RATINGS_AND_REVIEWS.md`) to guide AI-assisted implementation with server-side authentication.
- **Testing:** Validating extension endpoints and responses, and data flow between the storefront, extension, and external API.
- **Service contracts:** Using API contracts to bridge backend extensions and storefront implementations.
- **Phased storefront integration:** Working through requirements, architecture, and implementation using AI-assisted skills.
- **PDP integration:** Updating the product details block on the PDP to display reviews and Q&A with submission forms and pagination (without creating a new block).

---

## Next steps

Use the following suggestions to extend your product reviews service:

- **Add moderation:** Implement a moderation workflow for review and Q&A content before it is published.
- **Add authentication:** Require shoppers to be logged in to submit reviews or Q&A content, and associate submissions with customer accounts.
- **Add a subscription management page:** Create a storefront page where shoppers can view and edit their reviews.
- **Support multi-tenant deployments:** Extend the integration to support multiple Commerce tenants in a single App Builder app.
- **Add rate limiting:** Implement rate limits on the API to prevent abuse.
