jest.mock("@adobe/aio-sdk", () => ({
  Core: {
    Logger: jest.fn().mockReturnValue({
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
    }),
  },
}));

const {
  HTTP_OK,
  HTTP_BAD_REQUEST,
  HTTP_INTERNAL_ERROR,
  HTTP_BAD_GATEWAY,
  HTTP_NOT_FOUND,
} = require("../../../../actions/constants");

const action = require("../../../../actions/ugc/create-rating");

const CORS_HEADERS = {
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Content-Type": "application/json",
};

const ratingBody = { value: 4, customerId: "customer-abc" };
const encodedBody = Buffer.from(JSON.stringify(ratingBody)).toString("base64");

const SKU = "test-sku-456";

const BASE_PARAMS = {
  __ow_query: `sku=${SKU}`,
  UGC_API_BEARER_TOKEN: "test-bearer-token",
  UGC_API_BASE_URL: "https://api.example.com",
  __ow_body: encodedBody,
  LOG_LEVEL: "error",
};

describe("Given create-rating action", () => {
  let mockFetch;

  beforeEach(() => {
    mockFetch = jest.fn();
    global.fetch = mockFetch;
  });

  afterEach(() => {
    jest.clearAllMocks();
    jest.resetModules();
  });

  describe("When method is OPTIONS", () => {
    test("Then it returns 200 with CORS headers", async () => {
      const params = { ...BASE_PARAMS, __ow_method: "options" };

      const result = await action.main(params);

      expect(result).toEqual({
        statusCode: HTTP_OK,
        headers: CORS_HEADERS,
        body: "",
      });
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe("When sku is missing", () => {
    test("Then it returns 400 with error message", async () => {
      const params = { ...BASE_PARAMS, __ow_query: undefined };

      const result = await action.main(params);

      expect(result).toEqual({
        statusCode: HTTP_BAD_REQUEST,
        headers: CORS_HEADERS,
        body: { error: "Missing required parameter: sku" },
      });
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe("When UGC_API_BEARER_TOKEN is missing", () => {
    test("Then it returns 500", async () => {
      const params = { ...BASE_PARAMS, UGC_API_BEARER_TOKEN: undefined };

      const result = await action.main(params);

      expect(result).toEqual({
        statusCode: HTTP_INTERNAL_ERROR,
        headers: CORS_HEADERS,
        body: { error: "UGC API token not configured" },
      });
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe("When request body is malformed", () => {
    test("Then it returns 400 with invalid body message", async () => {
      const invalidBody = Buffer.from("{{invalid").toString("base64");
      const params = { ...BASE_PARAMS, __ow_body: invalidBody };

      const result = await action.main(params);

      expect(result).toEqual({
        statusCode: HTTP_BAD_REQUEST,
        headers: CORS_HEADERS,
        body: { error: "Invalid request body" },
      });
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe("When external API responds successfully", () => {
    test("Then it returns 201 with CORS headers and the created resource", async () => {
      const apiBody = { id: "new-rating-id", ...ratingBody };
      mockFetch.mockResolvedValueOnce({
        status: 201,
        json: async () => apiBody,
      });

      const result = await action.main(BASE_PARAMS);

      expect(result).toEqual({
        statusCode: 201,
        headers: CORS_HEADERS,
        body: apiBody,
      });
      expect(mockFetch).toHaveBeenCalledWith(
        `${BASE_PARAMS.UGC_API_BASE_URL}/api/ratings/${SKU}`,
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: `Bearer ${BASE_PARAMS.UGC_API_BEARER_TOKEN}`,
          }),
          body: JSON.stringify(ratingBody),
        }),
      );
    });
  });

  describe("When external API returns 404", () => {
    test("Then it forwards the 404 response verbatim", async () => {
      const apiBody = { error: "SKU not found" };
      mockFetch.mockResolvedValueOnce({
        status: HTTP_NOT_FOUND,
        json: async () => apiBody,
      });

      const result = await action.main(BASE_PARAMS);

      expect(result).toEqual({
        statusCode: HTTP_NOT_FOUND,
        headers: CORS_HEADERS,
        body: apiBody,
      });
    });
  });

  describe("When external API is unavailable", () => {
    test("Then it returns 502", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Network timeout"));

      const result = await action.main(BASE_PARAMS);

      expect(result).toEqual({
        statusCode: HTTP_BAD_GATEWAY,
        headers: CORS_HEADERS,
        body: { error: "External API unavailable" },
      });
    });
  });
});
