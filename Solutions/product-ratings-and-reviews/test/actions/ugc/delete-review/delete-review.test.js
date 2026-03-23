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

const action = require("../../../../actions/ugc/delete-review");

const CORS_HEADERS = {
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Content-Type": "application/json",
};

const BASE_PARAMS = {
  sku: "test-sku-123",
  reviewId: "review-abc-456",
  UGC_API_BEARER_TOKEN: "test-bearer-token",
  UGC_API_BASE_URL: "https://api.example.com",
  LOG_LEVEL: "error",
};

describe("Given delete-review action", () => {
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
      const params = { ...BASE_PARAMS, sku: undefined };

      const result = await action.main(params);

      expect(result).toEqual({
        statusCode: HTTP_BAD_REQUEST,
        headers: CORS_HEADERS,
        body: { error: "Missing required parameter: sku" },
      });
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe("When reviewId is missing", () => {
    test("Then it returns 400 with error message", async () => {
      const params = { ...BASE_PARAMS, reviewId: undefined };

      const result = await action.main(params);

      expect(result).toEqual({
        statusCode: HTTP_BAD_REQUEST,
        headers: CORS_HEADERS,
        body: { error: "Missing required parameter: reviewId" },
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

  describe("When external API responds successfully", () => {
    test("Then it returns the API statusCode and body with CORS headers", async () => {
      const apiBody = { deleted: true };
      mockFetch.mockResolvedValueOnce({
        status: 200,
        json: async () => apiBody,
      });

      const result = await action.main(BASE_PARAMS);

      expect(result).toEqual({
        statusCode: 200,
        headers: CORS_HEADERS,
        body: apiBody,
      });
      expect(mockFetch).toHaveBeenCalledWith(
        `${BASE_PARAMS.UGC_API_BASE_URL}/api/reviews/${BASE_PARAMS.sku}/${BASE_PARAMS.reviewId}`,
        expect.objectContaining({
          method: "DELETE",
          headers: expect.objectContaining({
            Authorization: `Bearer ${BASE_PARAMS.UGC_API_BEARER_TOKEN}`,
          }),
        }),
      );
    });
  });

  describe("When external API returns 404", () => {
    test("Then it forwards the 404 response verbatim", async () => {
      const apiBody = { error: "Review not found" };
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
      mockFetch.mockRejectedValueOnce(new Error("Connection reset"));

      const result = await action.main(BASE_PARAMS);

      expect(result).toEqual({
        statusCode: HTTP_BAD_GATEWAY,
        headers: CORS_HEADERS,
        body: { error: "External API unavailable" },
      });
    });
  });
});
