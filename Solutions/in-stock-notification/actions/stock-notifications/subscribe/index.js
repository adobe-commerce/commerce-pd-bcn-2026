const fetch = require("node-fetch");

const { Core } = require("@adobe/aio-sdk");
const stateLib = require("@adobe/aio-lib-state");

const {
  HTTP_BAD_REQUEST,
  HTTP_INTERNAL_ERROR,
  HTTP_OK,
} = require("../../constants");
const { checkMissingRequestInputs } = require("../../utils");

const TRAILING_SLASH_RE = /\/$/;

const CORS_HEADERS = {
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const TRACKED_SKUS_KEY = "tracked-skus";

async function main(params) {
  const logger = Core.Logger("stock-notifications-subscribe", {
    level: params.LOG_LEVEL || "info",
  });

  logger.info("Start processing subscribe request");

  if (params.__ow_method === "options") {
    return { statusCode: HTTP_OK, headers: CORS_HEADERS, body: "" };
  }

  const errorMessage = checkMissingRequestInputs(params, ["sku", "email"], []);
  if (errorMessage) {
    logger.error(`Invalid request parameters: ${errorMessage}`);
    return {
      statusCode: HTTP_BAD_REQUEST,
      headers: CORS_HEADERS,
      body: { success: false, error: errorMessage },
    };
  }

  const { sku, email } = params;
  const baseUrl = params.STOCK_NOTIFICATIONS_API_BASE_URL.replace(
    TRAILING_SLASH_RE,
    "",
  );

  try {
    const url = `${baseUrl}/api/stock-notifications/${encodeURIComponent(sku)}`;
    logger.debug(`Calling external API: POST ${url}`);

    const response = await fetch(url, {
      body: JSON.stringify({ email, subscribed: true }),
      headers: {
        Authorization: `Bearer ${params.STOCK_NOTIFICATIONS_API_KEY}`,
        "Content-Type": "application/json",
      },
      method: "POST",
    });

    const body = await response.json();

    if (response.ok && body.success) {
      // Track this SKU for the scheduled fallback (best-effort)
      try {
        const state = await stateLib.init({
          region: params.STATE_REGION || "amer",
        });
        const stateResult = await state.get(TRACKED_SKUS_KEY);
        const trackedSkus = stateResult?.value ?? [];

        if (!trackedSkus.includes(sku)) {
          trackedSkus.push(sku);
          await state.put(TRACKED_SKUS_KEY, trackedSkus);
          logger.debug(`Added SKU to tracked-skus: ${sku}`);
        }
      } catch (stateError) {
        logger.warn(
          `Failed to update tracked-skus in State (best-effort): ${stateError.message}`,
        );
      }
    }

    logger.info(`Subscribe completed for SKU: ${sku}`);
    return {
      statusCode: response.status,
      headers: CORS_HEADERS,
      body,
    };
  } catch (error) {
    logger.error(`Error processing subscribe request: ${error.message}`);
    return {
      statusCode: HTTP_INTERNAL_ERROR,
      headers: CORS_HEADERS,
      body: {
        success: false,
        error: `Failed to subscribe: ${error.message}`,
      },
    };
  }
}

exports.main = main;
