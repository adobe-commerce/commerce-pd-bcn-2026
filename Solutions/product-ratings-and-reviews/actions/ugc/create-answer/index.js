const { Core } = require("@adobe/aio-sdk");

const {
  badGatewayResponse,
  corsHeaders,
  invalidBodyResponse,
  missingParam,
  missingTokenResponse,
  parseBody,
  parseQuery,
  preflightResponse,
  proxyRequest,
} = require("../utils");

async function main(params) {
  const logger = Core.Logger("ugc-create-answer", {
    level: params.LOG_LEVEL || "info",
  });

  if (params.__ow_method === "options") {
    return preflightResponse();
  }

  const { sku, questionId } = parseQuery(params.__ow_query);

  if (!sku) {
    logger.warn("Missing required parameter: sku");
    return missingParam("sku");
  }

  if (!questionId) {
    logger.warn("Missing required parameter: questionId");
    return missingParam("questionId");
  }

  if (!params.UGC_API_BEARER_TOKEN) {
    logger.error("UGC API token not configured");
    return missingTokenResponse();
  }

  let body;

  try {
    body = parseBody(params.__ow_body);
  } catch {
    logger.warn("Invalid request body");
    return invalidBodyResponse();
  }

  try {
    const url = `${params.UGC_API_BASE_URL}/api/questions/${sku}/${questionId}/answers`;
    const result = await proxyRequest(
      url,
      "POST",
      params.UGC_API_BEARER_TOKEN,
      body,
    );

    logger.info("Answer created", { sku, questionId });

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
