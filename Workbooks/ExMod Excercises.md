# Experience Modernization Agent Exercises

This handout walks you through setup and exercises for the Experience Modernization (ExMod) Agent. Follow the steps in order; later exercises build on earlier ones.

For more information about the Experience Modernization Agent see:
- https://experienceleague.adobe.com/en/docs/experience-manager-cloud-service/content/ai-in-aem/agents/brand-experience/modernization/overview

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

### Update project package.json file

1. Clone your project repository locally.

1. Update the repository references in your `package.json` file to match the actual repo instead of the boilerplate.

1. Push this change upstream.

### Connect your repository to ExMod

1. Open the Experience Modernizer (ExMod) application: https://aemcoder.adobe.io/

1. Connect your storefront project to the ExMod application.

## Simple exercises

This exercise introduces the ExMod UI and the content migration flow.

### Update the homepage hero image from another website

**Prompt:**

```
Replace the hero image of the index page for the one in: https://www.adobestore.com/
```

### Change the style of the website

**Prompt:**

```
Update the design of the website to use Adobe's Spectrum design with a purple pastel color theme
```

### Migrate the style of the website

**Prompt:**

```
Update the style of the website to match https://wknd.site/us/en.html
```

### Migrate homepage content and style

Ask the agent to migrate the homepage content and style from a sample website.

Recommended sites:
- https://venia.magento.com/
- https://wknd.site/us/en.html

> **Warning:** This excercise will take upwards of 30-45 minutes! Consider one of the other excercises first if you are not ready to commit to this.

**Prompt:**

```
Migrate the homepage content from the following site: https://venia.magento.com/

Migrate the style to match the look of the homepage and the overall site.
```

> **Note:** If the agent stops "thinking..." it may be waiting for your input. If you have no response, simple tell it to "continue its tasks" so that it can move on to the next step in migration.

After the agent completes its tasks, the contents of the homepage file should closely resemble the source website's homepage.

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

1. Install the [Commerce storefront skills](https://experienceleague.adobe.com/developer/commerce/storefront/boilerplate/ai-agent-skills/) (select Claude as the agent).

1. Push the branch to the remote.

1. Switch to your `skills` branch in ExMod so the agent can use the Commerce skills.

> **Note:** If you have issues switching branches, reset your workspace and re-connect your GitHub repository with the target branch.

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
