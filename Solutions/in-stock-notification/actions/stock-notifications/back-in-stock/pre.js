const { Core } = require("@adobe/aio-sdk");
const stateLib = require("@adobe/aio-lib-state");

const { INVALID_STATE_KEY_CHARS_REGEX } = require("../../constants");
const { getClient } = require("../../oauth1a");

/**
 * Builds the App Builder State key for a notified SKU.
 * Sanitises the SKU to conform to State key character restrictions ([a-zA-Z0-9-_.]).
 *
 * @param {string} sku
 * @returns {string}
 */
function buildNotifiedKey(sku) {
  return `notified-${sku.replace(INVALID_STATE_KEY_CHARS_REGEX, "_")}`;
}

/**
 * Resolves a Commerce product_id to its SKU via the Commerce REST API.
 *
 * @param {string} productId
 * @param {object} params - Action params containing COMMERCE_BASE_URL and OAuth credentials
 * @param {object} logger
 * @returns {Promise<string>} Resolved SKU
 * @throws {Error} If the product cannot be found or the API call fails
 */
async function resolveSkuFromProductId(productId, params, logger) {
  const client = getClient({ url: params.COMMERCE_BASE_URL, params }, logger);

  const searchCriteria = [
    "searchCriteria[filter_groups][0][filters][0][field]=entity_id",
    `searchCriteria[filter_groups][0][filters][0][value]=${encodeURIComponent(productId)}`,
    "searchCriteria[filter_groups][0][filters][0][condition_type]=eq",
    "fields=items[sku]",
  ].join("&");

  const response = await client.get(`products?${searchCriteria}`);

  if (!response?.items?.length) {
    throw new Error(
      `Product with id ${productId} not found in Commerce REST API`,
    );
  }

  return response.items[0].sku;
}

/**
 * Pre-processes the transformed stock event data.
 *
 * Determines whether a back-in-stock notification should be sent by:
 * 1. Checking the product is currently in stock (qty > 0)
 * 2. Checking the product was NOT already in stock before this update (transition detection)
 * 3. Resolving the product_id to a SKU via Commerce REST API
 * 4. Checking the deduplication State key to avoid double-notifying
 *
 * @param {object} params - Action params
 * @param {{ productId: string, qty: number, isInStock: boolean, origIsInStock: boolean|undefined }} transformedData
 * @returns {Promise<{ skip: true, reason: string }|{ skip: false, sku: string }>}
 */
async function preProcess(params, transformedData) {
  const logger = Core.Logger("stock-notifications-back-in-stock-pre", {
    level: params.LOG_LEVEL || "info",
  });

  const { isInStock, origIsInStock, productId, qty } = transformedData;

  // 1. Product is not in stock — nothing to notify
  if (qty <= 0 || !isInStock) {
    return { reason: "Product is not in stock", skip: true };
  }

  // 2. Product was already in stock before this update — not a restock transition
  if (origIsInStock === true) {
    return {
      reason: "Product was already in stock before this update",
      skip: true,
    };
  }

  // 3. Resolve product_id → SKU via Commerce REST API
  let sku;
  try {
    sku = await resolveSkuFromProductId(productId, params, logger);
    logger.debug(`Resolved product_id ${productId} to SKU: ${sku}`);
  } catch (error) {
    // Re-throw so index.js logs it and returns an error response
    throw new Error(
      `SKU resolution failed for product_id ${productId}: ${error.message}`,
    );
  }

  // 4. Check deduplication: has this SKU already been notified within the last 24 hours?
  try {
    const state = await stateLib.init({
      region: params.STATE_REGION || "amer",
    });
    const notifiedKey = buildNotifiedKey(sku);
    const existing = await state.get(notifiedKey);

    if (existing?.value) {
      return {
        reason: `SKU ${sku} already notified within the deduplication window`,
        skip: true,
      };
    }
  } catch (stateError) {
    // Fail-open: if State is unavailable, proceed with notification rather than silently drop it
    logger.warn(
      `State check failed (fail-open, proceeding with notify): ${stateError.message}`,
    );
  }

  return { skip: false, sku };
}

module.exports = {
  buildNotifiedKey,
  preProcess,
};
