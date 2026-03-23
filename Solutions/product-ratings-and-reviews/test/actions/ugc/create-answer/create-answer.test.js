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

const action = require("../../../../actions/ugc/create-answer");

const CORS_HEADERS = {
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Content-Type": "application/json",
};

const answerBody = {
  text: "Yes, it includes a 2-year warranty.",
  author: "Support",
};
const encodedBody = Buffer.from(JSON.stringify(answerBody)).toString("base64");

const SKU = "test-sku-123";
const QUESTION_ID = "question-abc";

const BASE_PARAMS = {
  __ow_query: `sku=${SKU}&questionId=${QUESTION_ID}`,
  UGC_API_BEARER_TOKEN: "test-bearer-token",
  UGC_API_BASE_URL: "https://api.example.com",
  __ow_body: encodedBody,
  LOG_LEVEL: "error",
};

describe("Given create-answer action", () => {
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

  describe("When questionId is missing", () => {
    test("Then it returns 400 with error message", async () => {
      const params = { ...BASE_PARAMS, __ow_query: `sku=${SKU}` };

      const result = await action.main(params);

      expect(result).toEqual({
        statusCode: HTTP_BAD_REQUEST,
        headers: CORS_HEADERS,
        body: { error: "Missing required parameter: questionId" },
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
      const invalidBody = Buffer.from("{bad json").toString("base64");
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
      const apiBody = { id: "new-answer-id", ...answerBody };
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
        `${BASE_PARAMS.UGC_API_BASE_URL}/api/questions/${SKU}/${QUESTION_ID}/answers`,
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: `Bearer ${BASE_PARAMS.UGC_API_BEARER_TOKEN}`,
          }),
          body: JSON.stringify(answerBody),
        }),
      );
    });
  });

  describe("When external API returns 404", () => {
    test("Then it forwards the 404 response verbatim", async () => {
      const apiBody = { error: "Question not found" };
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
      mockFetch.mockRejectedValueOnce(new Error("Service unavailable"));

      const result = await action.main(BASE_PARAMS);

      expect(result).toEqual({
        statusCode: HTTP_BAD_GATEWAY,
        headers: CORS_HEADERS,
        body: { error: "External API unavailable" },
      });
    });
  });
});
