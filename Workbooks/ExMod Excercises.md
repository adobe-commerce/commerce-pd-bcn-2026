# Experience Modernizer Exercises

This handout walks you through setup and exercises for the Experience Modernizer (ExMod) application. Follow the steps in order; later exercises build on earlier ones.

## What you need

Before you begin, ensure you have:

- A GitHub account
- Access to the [site creator tool](https://da.live/app/adobe-commerce/storefront-tools/tools/site-creator/site-creator)
- Access to the document authoring space [`da.live`](https://da.live/)
- Ability to install GitHub apps in a repository you own or manage

## Setup

Complete these steps once so your environment is ready for the exercises.

1. Create a storefront using the site creator tool. The tool produces:
   - A GitHub repository from the Commerce storefront boilerplate
   - A document authoring space in `da.live`

1. Verify the setup by navigating to the project repository, published site, and content space.

1. Install or enable the following GitHub apps in your storefront project:
   - https://github.com/apps/aem-code-connector
   - https://github.com/apps/aem-code-sync

1. Open the Experience Modernizer (ExMod) application: https://aemcoder.adobe.io/

1. Connect your storefront project to the ExMod application.

## Simple exercise

This exercise introduces the ExMod UI and the content migration flow.

### Migrate homepage content and style

Ask the agent to migrate the homepage content and style from a sample website.

**Prompt:**

```
Migrate the homepage content from the following site: https://www.crosleyradio.com/

Migrate the style to match the look of the homepage and the overall site.
```

After the agent completes its tasks, the contents of your index file should closely resemble the source website's homepage.

> **Note:** All changes made by the agent in ExMod are local. They do not modify the source GitHub repository or document authoring space until you push or upload them.

### Save content changes

Push content changes from ExMod to the remote content space.

1. Click **Upload content** and select the content to upload.

1. Confirm that the remote content files update. Navigate to your `da.live` space to verify the changes and publish the content.

### Save code changes

> **Note:** During content migration, the agent may produce artifacts in the project that you do not need to save or push to the project repo.

Use the following prompt to clean up before pushing code:

**Prompt:**

```
Clean up any migration related artifacts that don't need to become part of the codebase
```

Push your code changes to the remote repository.

1. Open the **Code** tab.

1. Stage the files you want to keep, commit, and push to the remote branch.

1. After a minute or two, your code changes should be published to your site.

## Intermediate exercises

The following exercises use the planning workflow and Commerce storefront skills. Complete the prerequisites first.

### Prerequisites

1. Create a new branch named `skills` (optional).

1. Install the Commerce storefront skills (select Claude as the agent).

1. Push the branch to the remote.

1. Switch to your `skills` branch in ExMod so the agent can use the Commerce skills.

### Create social media share buttons

Work with the agent to add one or more social media share buttons to the product page.

**Prompt:**

```
Use the planning workflow to add a button to the product pages that allows the user to quickly share the product on social media platforms like Facebook and Twitter. The button should be displayed below the title section on the product detail page.
```

### Create a featured product block

Work with the agent to create a new content block that highlights a featured product.

**Prompt:**

```
Use the planning workflow to create a new block that highlights a featured product on the homepage. The content author should be able to just specify the SKU for the block in the content source. The block should fetch and display the product image, name, price, and a brief description. It should also include a "Buy Now" button that adds the product to the cart when clicked. Example SKU: ADB336
```

### Create a featured products page

This exercise builds on the featured product block. Work with the agent to create a new page that displays multiple featured products.

**Prompt:**

```
Create a new page that displays multiple featured products with the following SKUs: ADB336, ADB335, ADB334
```
