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
  const logger = Core.Logger("ugc-delete-answer", {
    level: params.LOG_LEVEL || "info",
  });

  if (params.__ow_method === "options") {
    return preflightResponse();
  }

  if (!params.sku) {
    logger.warn("Missing required parameter: sku");
    return missingParam("sku");
  }

  if (!params.questionId) {
    logger.warn("Missing required parameter: questionId");
    return missingParam("questionId");
  }

  if (!params.answerId) {
    logger.warn("Missing required parameter: answerId");
    return missingParam("answerId");
  }

  if (!params.UGC_API_BEARER_TOKEN) {
    logger.error("UGC API token not configured");
    return missingTokenResponse();
  }

  try {
    const url = `${params.UGC_API_BASE_URL}/api/questions/${params.sku}/${params.questionId}/answers/${params.answerId}`;
    const result = await proxyRequest(
      url,
      "DELETE",
      params.UGC_API_BEARER_TOKEN,
    );

    logger.info("Answer deleted", {
      sku: params.sku,
      questionId: params.questionId,
      answerId: params.answerId,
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
