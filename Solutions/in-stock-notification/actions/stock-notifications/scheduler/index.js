const fetch = require("node-fetch");

const { Core } = require("@adobe/aio-sdk");
const stateLib = require("@adobe/aio-lib-state");

const {
  HTTP_INTERNAL_ERROR,
  HTTP_OK,
  INVALID_STATE_KEY_CHARS_REGEX,
} = require("../../constants");
const { getClient } = require("../../oauth1a");

const TRACKED_SKUS_KEY = "tracked-skus";
const NOTIFICATION_DEDUP_TTL = 86_400; // 24 hours in seconds
const TRAILING_SLASH_RE = /\/$/;

/**
 * Builds the State deduplication key for a notified SKU.
 *
 * @param {string} sku
 * @returns {string}
 */
function buildNotifiedKey(sku) {
  return `notified-${sku.replace(INVALID_STATE_KEY_CHARS_REGEX, "_")}`;
}

/**
 * Checks the current stock level for a SKU via the Commerce REST API.
 *
 * @param {string} sku
 * @param {object} client - Authenticated Commerce REST client
 * @returns {Promise<number>} Current quantity
 */
async function getStockQty(sku, client) {
  const response = await client.get(`stockItems/${encodeURIComponent(sku)}`);
  return Number.parseFloat(response.qty ?? 0);
}

/**
 * Triggers back-in-stock notification emails via the external Notifications API.
 *
 * @param {string} sku
 * @param {object} params - Action params
 * @returns {Promise<boolean>} True if the notify call succeeded
 */
async function notifySku(sku, params, logger) {
  const baseUrl = params.STOCK_NOTIFICATIONS_API_BASE_URL.replace(
    TRAILING_SLASH_RE,
    "",
  );
  const url = `${baseUrl}/api/stock-notifications/${encodeURIComponent(sku)}/notify`;

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${params.STOCK_NOTIFICATIONS_API_KEY}`,
    },
    method: "POST",
  });

  const body = await response.json();

  if (!(response.ok && body.success)) {
    logger.error(
      `Notify API error for SKU ${sku}: ${body.error ?? response.status}`,
    );
    return false;
  }

  logger.info(
    `Notification sent for SKU: ${sku} — sent: ${body.result?.sent ?? 0}, totalSubscribers: ${body.result?.totalSubscribers ?? 0}`,
  );
  return true;
}

/**
 * Processes a single SKU: checks dedup, checks stock, notifies if needed.
 *
 * @param {string} sku
 * @param {object} state - Initialised aio-lib-state instance
 * @param {object} commerceClient - Authenticated Commerce REST client
 * @param {object} params - Action params
 * @param {object} logger
 * @returns {Promise<"notified"|"skipped"|"error">}
 */
async function processOneSku(sku, state, commerceClient, params, logger) {
  const notifiedKey = buildNotifiedKey(sku);

  // Skip if already notified within the deduplication window (fail-open)
  try {
    const existing = await state.get(notifiedKey);
    if (existing?.value) {
      logger.debug(`SKU ${sku} already notified within dedup window, skipping`);
      return "skipped";
    }
  } catch (stateError) {
    logger.warn(
      `State read failed for SKU ${sku} (fail-open, proceeding): ${stateError.message}`,
    );
  }

  // Check current stock level via Commerce REST API
  let qty;
  try {
    qty = await getStockQty(sku, commerceClient);
  } catch (commerceError) {
    logger.error(
      `Commerce REST error for SKU ${sku}: ${commerceError.message}`,
    );
    return "error";
  }

  if (qty <= 0) {
    logger.debug(`SKU ${sku} is out of stock (qty=${qty}), skipping`);
    return "skipped";
  }

  // Product is in stock — trigger notifications
  try {
    const success = await notifySku(sku, params, logger);
    if (success) {
      // Record deduplication flag (best-effort)
      try {
        await state.put(notifiedKey, "1", { ttl: NOTIFICATION_DEDUP_TTL });
      } catch (stateWriteError) {
        logger.warn(
          `Failed to write dedup key for SKU ${sku}: ${stateWriteError.message}`,
        );
      }
      return "notified";
    }
    return "error";
  } catch (notifyError) {
    logger.error(`Notify call failed for SKU ${sku}: ${notifyError.message}`);
    return "error";
  }
}

async function main(params) {
  const logger = Core.Logger("stock-notifications-scheduler", {
    level: params.LOG_LEVEL || "info",
  });

  logger.info("Scheduled stock-notifications fallback started");

  try {
    const state = await stateLib.init({
      region: params.STATE_REGION || "amer",
    });

    // Load the set of SKUs that have ever been subscribed
    const stateResult = await state.get(TRACKED_SKUS_KEY);
    const trackedSkus = stateResult?.value ?? [];

    if (trackedSkus.length === 0) {
      logger.info("No tracked SKUs found, exiting");
      return {
        statusCode: HTTP_OK,
        body: { message: "No tracked SKUs", success: true },
      };
    }

    logger.info(`Processing ${trackedSkus.length} tracked SKU(s)`);

    const commerceClient = getClient(
      { url: params.COMMERCE_BASE_URL, params },
      logger,
    );

    const summary = { notified: 0, skipped: 0, errors: 0 };

    for (const sku of trackedSkus) {
      const outcome = await processOneSku(
        sku,
        state,
        commerceClient,
        params,
        logger,
      );
      if (outcome === "notified") {
        summary.notified++;
      } else if (outcome === "skipped") {
        summary.skipped++;
      } else {
        summary.errors++;
      }
    }

    logger.info(
      `Scheduler completed — notified: ${summary.notified}, skipped: ${summary.skipped}, errors: ${summary.errors}`,
    );

    return {
      statusCode: HTTP_OK,
      body: { success: true, summary },
    };
  } catch (error) {
    logger.error(`Scheduler failed with unexpected error: ${error.message}`);
    return {
      statusCode: HTTP_INTERNAL_ERROR,
      body: { error: error.message, success: false },
    };
  }
}

exports.main = main;
