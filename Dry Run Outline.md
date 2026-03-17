# PD BCN 2026 - Dry Run Guide

This guide is for dry run participants to follow the workbooks. There are **3 use cases**, each with its own workbook. Participants can try any use case.

---

## Common Pre-requisites

1. **Run the setup script** to verify your OS/versions and install necessary software (see [README](./README.md) for details)
2. **Claude Code CLI** installed and configured

## Common Artifacts

| # | Artifact | Details |
|---|----------|---------|
| 1 | Dev Console Project | Adobe Developer Console project |
| 2 | ACCS Instance | Adobe Commerce Cloud Service instance |
| 3 | Storefront Site | Your storefront site |
| 4 | Claude Code Config | Claude Code configuration |
| 5 | Dummy API Swagger | https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/ |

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
