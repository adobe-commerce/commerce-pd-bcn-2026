const { Core } = require("@adobe/aio-sdk");

const { HTTP_BAD_REQUEST, HTTP_INTERNAL_ERROR } = require("../../constants");
const {
  actionErrorResponse,
  actionSuccessResponse,
} = require("../../responses");
const { stringParameters } = require("../../utils");
const { postProcess } = require("./post");
const { preProcess } = require("./pre");
const { sendData } = require("./sender");
const { transformData } = require("./transformer");
const { validateData } = require("./validator");

async function main(params) {
  const logger = Core.Logger("stock-notifications-back-in-stock", {
    level: params.LOG_LEVEL || "info",
  });

  logger.info("Start processing back-in-stock request");
  logger.debug(`Received params: ${stringParameters(params)}`);

  try {
    logger.debug(`Validate data: ${JSON.stringify(params.data)}`);
    const validation = validateData(params.data);
    if (!validation.success) {
      logger.error(`Validation failed with error: ${validation.message}`);
      return actionErrorResponse(HTTP_BAD_REQUEST, validation.message);
    }

    logger.debug(`Transform data: ${JSON.stringify(params.data)}`);
    const transformedData = transformData(params.data);

    logger.debug("Pre-processing data");
    const preProcessed = await preProcess(params, transformedData);

    if (preProcessed.skip) {
      logger.info(`Skipping notification: ${preProcessed.reason}`);
      return actionSuccessResponse(preProcessed.reason);
    }

    logger.debug(`Sending notification for SKU: ${preProcessed.sku}`);
    const result = await sendData(params, transformedData, preProcessed);

    if (!result.success) {
      logger.error(`Send data failed: ${result.message}`);
      return actionErrorResponse(result.statusCode, result.message);
    }

    logger.debug("Post-processing data");
    await postProcess(params, transformedData, preProcessed, result);

    logger.info(
      `Back-in-stock notification triggered successfully for SKU: ${preProcessed.sku}`,
    );
    return actionSuccessResponse(
      `Back-in-stock notification triggered for SKU: ${preProcessed.sku}`,
    );
  } catch (error) {
    logger.error(`Error processing the request: ${error.message}`);
    return actionErrorResponse(HTTP_INTERNAL_ERROR, error.message);
  }
}

exports.main = main;
