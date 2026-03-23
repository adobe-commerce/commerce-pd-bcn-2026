const { Core } = require("@adobe/aio-sdk");
const stateLib = require("@adobe/aio-lib-state");

const { buildNotifiedKey } = require("./pre");

const NOTIFICATION_DEDUP_TTL = 86_400; // 24 hours in seconds

/**
 * Post-processes a successful back-in-stock notification.
 *
 * Writes a deduplication flag to App Builder State so that neither the
 * event-driven handler nor the scheduled fallback will re-notify for the
 * same SKU within the next 24 hours.
 *
 * @param {object} params - Action params
 * @param {object} transformedData - Transformed event data
 * @param {{ skip: false, sku: string }} preProcessed - Pre-processing result
 * @param {{ success: boolean, result?: object }} sendResult - Result from sender
 */
async function postProcess(params, _transformedData, preProcessed, sendResult) {
  const logger = Core.Logger("stock-notifications-back-in-stock-post", {
    level: params.LOG_LEVEL || "info",
  });

  if (!sendResult.success) {
    return;
  }

  const { sku } = preProcessed;
  const notifiedKey = buildNotifiedKey(sku);

  try {
    const state = await stateLib.init({
      region: params.STATE_REGION || "amer",
    });
    await state.put(notifiedKey, "1", { ttl: NOTIFICATION_DEDUP_TTL });
    logger.debug(
      `Deduplication key written for SKU ${sku} (TTL: ${NOTIFICATION_DEDUP_TTL}s)`,
    );
  } catch (stateError) {
    // Best-effort — a State write failure must not fail the overall action
    logger.warn(
      `Failed to write deduplication key for SKU ${sku} (best-effort): ${stateError.message}`,
    );
  }
}

module.exports = {
  postProcess,
};
