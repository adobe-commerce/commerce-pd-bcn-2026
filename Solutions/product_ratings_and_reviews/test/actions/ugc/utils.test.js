const {
  HTTP_OK,
  HTTP_BAD_REQUEST,
  HTTP_INTERNAL_ERROR,
  HTTP_BAD_GATEWAY,
} = require("../../../actions/constants");

const {
  badGatewayResponse,
  corsHeaders,
  invalidBodyResponse,
  missingParam,
  missingTokenResponse,
  parseBody,
  preflightResponse,
  proxyRequest,
} = require("../../../actions/ugc/utils");

const EXPECTED_CORS_HEADERS = {
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Content-Type": "application/json",
};

afterEach(() => {
  jest.clearAllMocks();
  jest.resetModules();
});

describe("Given ugc utils", () => {
  describe("corsHeaders()", () => {
    test("Then it returns the expected CORS header object", () => {
      expect(corsHeaders()).toEqual(EXPECTED_CORS_HEADERS);
    });

    test("Then each call returns a new object copy", () => {
      const first = corsHeaders();
      const second = corsHeaders();
      expect(first).not.toBe(second);
      expect(first).toEqual(second);
    });
  });

  describe("preflightResponse()", () => {
    test("Then it returns 200 with CORS headers and empty body", () => {
      expect(preflightResponse()).toEqual({
        statusCode: HTTP_OK,
        headers: EXPECTED_CORS_HEADERS,
        body: "",
      });
    });
  });

  describe("missingParam(name)", () => {
    test("Then it returns 400 with the parameter name in the error message", () => {
      expect(missingParam("sku")).toEqual({
        statusCode: HTTP_BAD_REQUEST,
        headers: EXPECTED_CORS_HEADERS,
        body: { error: "Missing required parameter: sku" },
      });
    });

    test("Then it includes any parameter name in the message", () => {
      const result = missingParam("reviewId");
      expect(result.body.error).toBe("Missing required parameter: reviewId");
      expect(result.statusCode).toBe(HTTP_BAD_REQUEST);
    });
  });

  describe("missingTokenResponse()", () => {
    test("Then it returns 500 with token error message and CORS headers", () => {
      expect(missingTokenResponse()).toEqual({
        statusCode: HTTP_INTERNAL_ERROR,
        headers: EXPECTED_CORS_HEADERS,
        body: { error: "UGC API token not configured" },
      });
    });
  });

  describe("badGatewayResponse()", () => {
    test("Then it returns 502 with unavailable message and CORS headers", () => {
      expect(badGatewayResponse()).toEqual({
        statusCode: HTTP_BAD_GATEWAY,
        headers: EXPECTED_CORS_HEADERS,
        body: { error: "External API unavailable" },
      });
    });
  });

  describe("invalidBodyResponse()", () => {
    test("Then it returns 400 with invalid body message and CORS headers", () => {
      expect(invalidBodyResponse()).toEqual({
        statusCode: HTTP_BAD_REQUEST,
        headers: EXPECTED_CORS_HEADERS,
        body: { error: "Invalid request body" },
      });
    });
  });

  describe("parseBody(rawBody)", () => {
    describe("When rawBody is undefined", () => {
      test("Then it returns an empty object", () => {
        expect(parseBody(undefined)).toEqual({});
      });
    });

    describe("When rawBody is null", () => {
      test("Then it returns an empty object", () => {
        expect(parseBody(null)).toEqual({});
      });
    });

    describe("When rawBody is an empty string", () => {
      test("Then it returns an empty object", () => {
        expect(parseBody("")).toEqual({});
      });
    });

    describe("When rawBody is valid base64-encoded JSON", () => {
      test("Then it returns the parsed object", () => {
        const original = { text: "Great product", rating: 5 };
        const encoded = Buffer.from(JSON.stringify(original)).toString("base64");

        expect(parseBody(encoded)).toEqual(original);
      });
    });

    describe("When rawBody is base64 but not valid JSON", () => {
      test("Then it throws a SyntaxError", () => {
        const encoded = Buffer.from("not valid json {{{").toString("base64");

        expect(() => parseBody(encoded)).toThrow(SyntaxError);
      });
    });
  });

  describe("proxyRequest(url, method, token, body)", () => {
    let mockFetch;

    beforeEach(() => {
      mockFetch = jest.fn();
      global.fetch = mockFetch;
    });

    describe("When called without a body", () => {
      test("Then it calls fetch with correct URL, method, and Authorization header", async () => {
        const responseData = { id: "1", text: "Test" };
        mockFetch.mockResolvedValueOnce({
          status: 200,
          json: async () => responseData,
        });

        const result = await proxyRequest(
          "https://api.example.com/api/reviews/sku-123",
          "GET",
          "test-token",
        );

        expect(mockFetch).toHaveBeenCalledWith(
          "https://api.example.com/api/reviews/sku-123",
          {
            method: "GET",
            headers: {
              Authorization: "Bearer test-token",
              "Content-Type": "application/json",
            },
          },
        );
        expect(result).toEqual({ statusCode: 200, body: responseData });
      });
    });

    describe("When called with a body", () => {
      test("Then it includes the serialized body in fetch options", async () => {
        const requestBody = { text: "My review", rating: 4 };
        mockFetch.mockResolvedValueOnce({
          status: 201,
          json: async () => ({ id: "new-id" }),
        });

        await proxyRequest(
          "https://api.example.com/api/reviews/sku-123",
          "POST",
          "test-token",
          requestBody,
        );

        expect(mockFetch).toHaveBeenCalledWith(
          "https://api.example.com/api/reviews/sku-123",
          expect.objectContaining({
            method: "POST",
            body: JSON.stringify(requestBody),
          }),
        );
      });
    });

    describe("When fetch returns a non-200 status", () => {
      test("Then it returns the external status code verbatim", async () => {
        mockFetch.mockResolvedValueOnce({
          status: 404,
          json: async () => ({ error: "Not found" }),
        });

        const result = await proxyRequest(
          "https://api.example.com/api/reviews/sku-123",
          "GET",
          "test-token",
        );

        expect(result.statusCode).toBe(404);
        expect(result.body).toEqual({ error: "Not found" });
      });
    });

    describe("When fetch throws a network error", () => {
      test("Then it propagates the error", async () => {
        mockFetch.mockRejectedValueOnce(new Error("ECONNREFUSED"));

        await expect(
          proxyRequest(
            "https://api.example.com/api/reviews/sku-123",
            "GET",
            "test-token",
          ),
        ).rejects.toThrow("ECONNREFUSED");
      });
    });
  });
});
