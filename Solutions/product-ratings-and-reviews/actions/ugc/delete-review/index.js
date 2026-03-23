const { Core } = require("@adobe/aio-sdk");

const {
  badGatewayResponse,
  corsHeaders,
  missingParam,
  missingTokenResponse,
  preflightResponse,
  proxyRequest,
} = require("../utils");

async function main(params) {
  const logger = Core.Logger("ugc-delete-review", {
    level: params.LOG_LEVEL || "info",
  });

  if (params.__ow_method === "options") {
    return preflightResponse();
  }

  if (!params.sku) {
    logger.warn("Missing required parameter: sku");
    return missingParam("sku");
  }

  if (!params.reviewId) {
    logger.warn("Missing required parameter: reviewId");
    return missingParam("reviewId");
  }

  if (!params.UGC_API_BEARER_TOKEN) {
    logger.error("UGC API token not configured");
    return missingTokenResponse();
  }

  try {
    const url = `${params.UGC_API_BASE_URL}/api/reviews/${params.sku}/${params.reviewId}`;
    const result = await proxyRequest(
      url,
      "DELETE",
      params.UGC_API_BEARER_TOKEN,
    );

    logger.info("Review deleted", {
      sku: params.sku,
      reviewId: params.reviewId,
    });

    return {
      statusCode: result.statusCode,
      headers: corsHeaders(),
      body: result.body,
    };
  } catch (error) {
    logger.error(`External API unavailable: ${error.message}`);
    return badGatewayResponse();
  }
}

exports.main = main;
