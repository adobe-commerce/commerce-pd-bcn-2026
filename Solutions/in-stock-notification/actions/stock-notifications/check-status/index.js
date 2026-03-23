const fetch = require("node-fetch");

const { Core } = require("@adobe/aio-sdk");

const {
  HTTP_BAD_REQUEST,
  HTTP_INTERNAL_ERROR,
  HTTP_OK,
} = require("../../constants");
const { checkMissingRequestInputs } = require("../../utils");

const TRAILING_SLASH_RE = /\/$/;

const CORS_HEADERS = {
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

async function main(params) {
  const logger = Core.Logger("stock-notifications-check-status", {
    level: params.LOG_LEVEL || "info",
  });

  logger.info("Start processing check-status request");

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
    const url = `${baseUrl}/api/stock-notifications/${encodeURIComponent(sku)}?email=${encodeURIComponent(email)}`;
    logger.debug(`Calling external API: GET ${url}`);

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${params.STOCK_NOTIFICATIONS_API_KEY}`,
      },
      method: "GET",
    });

    const body = await response.json();
    logger.info(`Check-status completed for SKU: ${sku}`);

    return {
      statusCode: response.status,
      headers: CORS_HEADERS,
      body,
    };
  } catch (error) {
    logger.error(`Error checking subscription status: ${error.message}`);
    return {
      statusCode: HTTP_INTERNAL_ERROR,
      headers: CORS_HEADERS,
      body: {
        success: false,
        error: `Failed to check subscription status: ${error.message}`,
      },
    };
  }
}

exports.main = main;
