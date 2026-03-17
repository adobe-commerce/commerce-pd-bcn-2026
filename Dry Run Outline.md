# PD BCN 2026 - Dry Run Guide

> **Disclaimer:** The workbooks are currently in draft and undergoing grammatical and editorial revisions. For the purposes of this dry run, please treat them as directional guidance and apply your best judgment where instructions may be incomplete or unclear.
>
> Feedback collected from the dry run will be incorporated to finalize the workbooks into comprehensive, step-by-step guides for the actual lab session. Please note down any issues, suggestions, or areas of confusion as you work through the exercises and share them with us after the session.

This guide is for dry run participants to follow the workbooks. There are **3 use cases**, each with its own workbook. Participants can try any use case.

---

## Common Pre-requisites

1. **Run the setup script** to verify your OS/versions and install necessary software (see [README](./README.md) for details)
2. **Claude Code CLI** installed and configured

## Common Artifacts

### 1. Dev Console Project

**Pre-provisioned.** Each participant has their own project. Projects follow the naming convention:

```
DRYRUN PD 26 BCN XX
```

where `XX` is your assigned number from `01` to `15`.

### 2. ACCS Instance

**Created during the lab.** You will set up your own Adobe Commerce Cloud Service instance as part of the workbook.

### 3. Storefront Site

**Created during the lab.** You will create your storefront site using the [Site Creator Tool](https://da.live/app/adobe-commerce/storefront-tools/tools/site-creator/site-creator#) as part of the workbook.

### 4. Claude Code Config

Save the following configuration to `.claude/settings.local.json` in your project directory:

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

### 5. Dummy API Swagger

Available at: https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/

---

## Use Cases

| # | Use Case |
|---|----------|
| 1 | [Implement Ratings, Reviews and Q&A for each product](#use-case-1-implement-ratings-reviews-and-qa-for-each-product) |
| 2 | [Implement Out of Stock Notification for each product](#use-case-2-implement-out-of-stock-notification-for-each-product) |
| 3 | [Implement Shipping Estimates](#use-case-3-implement-shipping-estimates) |

---

### Use Case 1: Implement Ratings, Reviews and Q&A for each product

**Pre-requisites:** Same as [Common Pre-requisites](#common-pre-requisites)

**Artifacts:**

| # | Artifact | Link |
|---|----------|------|
| 1 | Common Artifacts | See [Common Artifacts](#common-artifacts) |
| 2 | Dummy API Contract | [PRODUCT_RATINGS_AND_REVIEWS.md](https://github.com/adobe-commerce/pd-bcn-2026-dummy-apis/blob/main/PRODUCT_RATINGS_AND_REVIEWS.md) |
| 3 | Workbook | [Product Reviews Extension](https://git.corp.adobe.com/AdobeDocs/commerce.en/blob/159f24d6b579d96193459ebf197d97672acb17ba/help/cloud-service/tutorials/product-reviews-extension.md) |

---

### Use Case 2: Implement Out of Stock Notification for each product

**Pre-requisites:** Same as [Common Pre-requisites](#common-pre-requisites)

**Artifacts:**

| # | Artifact | Link |
|---|----------|------|
| 1 | Common Artifacts | See [Common Artifacts](#common-artifacts) |
| 2 | Dummy API Contract | [STOCK_NOTIFICATIONS.md](https://github.com/adobe-commerce/pd-bcn-2026-dummy-apis/blob/main/STOCK_NOTIFICATIONS.md) |
| 3 | Workbook | [In-Stock Notification Extension](https://git.corp.adobe.com/AdobeDocs/commerce.en/blob/0e91d7d02ddb2921423378c93e7993832001af2d/help/cloud-service/tutorials/in-stock-notification-extension.md) |

---

### Use Case 3: Implement Shipping Estimates

**Pre-requisites:** Same as [Common Pre-requisites](#common-pre-requisites)

**Artifacts:**

| # | Artifact | Link |
|---|----------|------|
| 1 | Common Artifacts | See [Common Artifacts](#common-artifacts) |
| 2 | Dummy API Contract | [SHIPPING_ESTIMATES.md](https://github.com/adobe-commerce/pd-bcn-2026-dummy-apis/blob/main/SHIPPING_ESTIMATES.md) |
| 3 | Workbook | [Delivery Estimates Extension](https://git.corp.adobe.com/AdobeDocs/commerce.en/blob/125b36a7cf861aaca72dbbb6ea31a5f1202896d9/help/cloud-service/tutorials/delivery-estimates-extension.md) |
