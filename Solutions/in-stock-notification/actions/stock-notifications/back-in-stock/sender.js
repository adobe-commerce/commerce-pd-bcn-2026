const fetch = require("node-fetch");

const { Core } = require("@adobe/aio-sdk");

const { HTTP_INTERNAL_ERROR } = require("../../constants");

const TRAILING_SLASH_RE = /\/$/;

/**
 * Calls the external Stock Notifications API to trigger back-in-stock emails
 * for all subscribers of the given SKU.
 *
 * @param {object} params - Action params containing STOCK_NOTIFICATIONS_API_BASE_URL and STOCK_NOTIFICATIONS_API_KEY
 * @param {object} transformedData - Transformed event data (unused directly; SKU comes from preProcessed)
 * @param {{ skip: false, sku: string }} preProcessed - Pre-processing result containing the resolved SKU
 * @returns {Promise<{ success: boolean, statusCode?: number, message?: string, result?: object }>}
 */
async function sendData(params, _transformedData, preProcessed) {
  const logger = Core.Logger("stock-notifications-back-in-stock-sender", {
    level: params.LOG_LEVEL || "info",
  });

  const { sku } = preProcessed;
  const baseUrl = params.STOCK_NOTIFICATIONS_API_BASE_URL.replace(
    TRAILING_SLASH_RE,
    "",
  );
  const url = `${baseUrl}/api/stock-notifications/${encodeURIComponent(sku)}/notify`;

  logger.info(`Sending back-in-stock notification for SKU: ${sku}`);
  logger.debug(`Calling external API: POST ${url}`);

  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${params.STOCK_NOTIFICATIONS_API_KEY}`,
      },
      method: "POST",
    });

    const body = await response.json();

    if (!(response.ok && body.success)) {
      logger.error(
        `External notify API returned an error for SKU ${sku}: ${JSON.stringify(body)}`,
      );
      return {
        message: body.error ?? `External API error: ${response.status}`,
        statusCode: response.status,
        success: false,
      };
    }

    logger.info(
      `Notification sent for SKU: ${sku} — sent: ${body.result?.sent ?? 0}, totalSubscribers: ${body.result?.totalSubscribers ?? 0}`,
    );
    return { result: body.result, success: true };
  } catch (error) {
    logger.error(
      `Network error calling notify endpoint for SKU ${sku}: ${error.message}`,
    );
    return {
      message: error.message,
      statusCode: HTTP_INTERNAL_ERROR,
      success: false,
    };
  }
}

module.exports = {
  sendData,
};
