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
  const logger = Core.Logger("ugc-get-product-ugc", {
    level: params.LOG_LEVEL || "info",
  });

  if (params.__ow_method === "options") {
    return preflightResponse();
  }

  if (!params.sku) {
    logger.warn("Missing required parameter: sku");
    return missingParam("sku");
  }

  if (!params.UGC_API_BEARER_TOKEN) {
    logger.error("UGC API token not configured");
    return missingTokenResponse();
  }

  try {
    const url = `${params.UGC_API_BASE_URL}/api/product-ugc/${params.sku}`;
    const result = await proxyRequest(url, "GET", params.UGC_API_BEARER_TOKEN);

    logger.info("Product UGC summary fetched", { sku: params.sku });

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
