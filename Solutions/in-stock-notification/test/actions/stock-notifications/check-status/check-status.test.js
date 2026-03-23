jest.mock("node-fetch");
const fetch = require("node-fetch");

const action = require("../../../../actions/stock-notifications/check-status");
const { HTTP_BAD_REQUEST, HTTP_OK } = require("../../../../actions/constants");

const BASE_PARAMS = {
  LOG_LEVEL: "silent",
  STOCK_NOTIFICATIONS_API_BASE_URL: "https://notifications.example.com",
  STOCK_NOTIFICATIONS_API_KEY: "test-api-key",
};

afterEach(() => {
  jest.clearAllMocks();
  jest.resetModules();
});

describe("Given stock-notifications check-status action", () => {
  describe("When method main is defined", () => {
    test("Then is an instance of Function", () => {
      expect(action.main).toBeInstanceOf(Function);
    });
  });

  describe("When an OPTIONS preflight request is received", () => {
    test("Then returns 200 with CORS headers", async () => {
      const params = { ...BASE_PARAMS, __ow_method: "options" };
      const response = await action.main(params);
      expect(response.statusCode).toBe(HTTP_OK);
      expect(response.headers["Access-Control-Allow-Origin"]).toBe("*");
    });
  });

  describe("When required parameters are missing", () => {
    test("Then returns 400 when sku is missing", async () => {
      const params = { ...BASE_PARAMS, email: "shopper@example.com" };
      const response = await action.main(params);
      expect(response.statusCode).toBe(HTTP_BAD_REQUEST);
      expect(response.body.success).toBe(false);
    });

    test("Then returns 400 when email is missing", async () => {
      const params = { ...BASE_PARAMS, sku: "ADB153" };
      const response = await action.main(params);
      expect(response.statusCode).toBe(HTTP_BAD_REQUEST);
      expect(response.body.success).toBe(false);
    });

    test("Then returns 400 when both sku and email are missing", async () => {
      const response = await action.main(BASE_PARAMS);
      expect(response.statusCode).toBe(HTTP_BAD_REQUEST);
    });
  });

  describe("When valid parameters are provided", () => {
    test("Then proxies the request and returns external API response", async () => {
      const externalBody = {
        success: true,
        result: {
          sku: "ADB153",
          email: "shopper@example.com",
          subscribed: false,
        },
      };
      fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue(externalBody),
      });

      const params = {
        ...BASE_PARAMS,
        sku: "ADB153",
        email: "shopper@example.com",
      };
      const response = await action.main(params);

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/stock-notifications/ADB153"),
        expect.objectContaining({
          method: "GET",
          headers: expect.objectContaining({
            Authorization: "Bearer test-api-key",
          }),
        }),
      );
      expect(response.statusCode).toBe(200);
      expect(response.body).toEqual(externalBody);
      expect(response.headers["Access-Control-Allow-Origin"]).toBe("*");
    });

    test("Then URL-encodes the email query parameter", async () => {
      fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue({ success: true, result: {} }),
      });

      const params = {
        ...BASE_PARAMS,
        sku: "ADB153",
        email: "shopper+test@example.com",
      };
      await action.main(params);

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("shopper%2Btest%40example.com"),
        expect.any(Object),
      );
    });

    test("Then surfaces non-200 responses from external API", async () => {
      const errorBody = { success: false, error: "Invalid API key" };
      fetch.mockResolvedValue({
        ok: false,
        status: 403,
        json: jest.fn().mockResolvedValue(errorBody),
      });

      const params = {
        ...BASE_PARAMS,
        sku: "ADB153",
        email: "shopper@example.com",
      };
      const response = await action.main(params);

      expect(response.statusCode).toBe(403);
      expect(response.body).toEqual(errorBody);
    });
  });

  describe("When a network error occurs", () => {
    test("Then returns 500 with error message", async () => {
      fetch.mockRejectedValue(new Error("ECONNREFUSED"));

      const params = {
        ...BASE_PARAMS,
        sku: "ADB153",
        email: "shopper@example.com",
      };
      const response = await action.main(params);

      expect(response.statusCode).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain("ECONNREFUSED");
    });
  });

  describe("When STOCK_NOTIFICATIONS_API_BASE_URL has a trailing slash", () => {
    test("Then the request URL is still correct", async () => {
      fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue({ success: true, result: {} }),
      });

      const params = {
        ...BASE_PARAMS,
        STOCK_NOTIFICATIONS_API_BASE_URL: "https://notifications.example.com/",
        sku: "ADB153",
        email: "test@example.com",
      };
      await action.main(params);

      const [url] = fetch.mock.calls[0];
      expect(url).not.toContain("//api");
    });
  });
});
