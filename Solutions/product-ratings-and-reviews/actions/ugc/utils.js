const {
  HTTP_BAD_GATEWAY,
  HTTP_BAD_REQUEST,
  HTTP_INTERNAL_ERROR,
  HTTP_OK,
} = require("../constants");

const CORS_HEADERS = {
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Content-Type": "application/json",
};

const corsHeaders = () => ({ ...CORS_HEADERS });

const preflightResponse = () => ({
  statusCode: HTTP_OK,
  headers: corsHeaders(),
  body: "",
});

const missingParam = (name) => ({
  statusCode: HTTP_BAD_REQUEST,
  headers: corsHeaders(),
  body: { error: `Missing required parameter: ${name}` },
});

const missingTokenResponse = () => ({
  statusCode: HTTP_INTERNAL_ERROR,
  headers: corsHeaders(),
  body: { error: "UGC API token not configured" },
});

const badGatewayResponse = () => ({
  statusCode: HTTP_BAD_GATEWAY,
  headers: corsHeaders(),
  body: { error: "External API unavailable" },
});

const invalidBodyResponse = () => ({
  statusCode: HTTP_BAD_REQUEST,
  headers: corsHeaders(),
  body: { error: "Invalid request body" },
});

const parseBody = (rawBody) => {
  if (!rawBody) {
    return {};
  }

  return JSON.parse(Buffer.from(rawBody, "base64").toString("utf-8"));
};

// With raw-http: true, query string params land in params.__ow_query
// as a URL-encoded string instead of being merged into params directly.
const parseQuery = (rawQuery) => {
  if (!rawQuery) {
    return {};
  }

  return Object.fromEntries(new URLSearchParams(rawQuery));
};

const proxyRequest = async (url, method, token, body) => {
  const options = {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  };

  if (body !== undefined) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url, options);
  const responseBody = await response.json();

  return {
    statusCode: response.status,
    body: responseBody,
  };
};

module.exports = {
  badGatewayResponse,
  corsHeaders,
  invalidBodyResponse,
  missingParam,
  missingTokenResponse,
  parseBody,
  parseQuery,
  preflightResponse,
  proxyRequest,
};
