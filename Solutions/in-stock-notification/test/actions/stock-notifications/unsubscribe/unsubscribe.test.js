jest.mock("node-fetch");
const fetch = require("node-fetch");

jest.mock("@adobe/aio-lib-state");
const stateLib = require("@adobe/aio-lib-state");

const action = require("../../../../actions/stock-notifications/unsubscribe");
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

describe("Given stock-notifications unsubscribe action", () => {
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
  });

  describe("When a valid unsubscribe request is received", () => {
    test("Then calls external API with subscribed: false", async () => {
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
          method: "POST",
          body: JSON.stringify({
            email: "shopper@example.com",
            subscribed: false,
          }),
        }),
      );
      expect(response.statusCode).toBe(200);
      expect(response.body).toEqual(externalBody);
    });

    test("Then does NOT modify App Builder State", async () => {
      fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue({ success: true, result: {} }),
      });

      const params = {
        ...BASE_PARAMS,
        sku: "ADB153",
        email: "nobody@example.com",
      };
      await action.main(params);

      expect(stateLib.init).not.toHaveBeenCalled();
    });

    test("Then handles idempotent unsubscribe (not subscribed) gracefully", async () => {
      const externalBody = {
        success: true,
        result: {
          sku: "ADB153",
          email: "nobody@example.com",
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
        email: "nobody@example.com",
      };
      const response = await action.main(params);

      expect(response.statusCode).toBe(200);
      expect(response.body.result.subscribed).toBe(false);
    });
  });

  describe("When the external API returns an error", () => {
    test("Then surfaces the error to the caller", async () => {
      const errorBody = { success: false, error: "Invalid API key" };
      fetch.mockResolvedValue({
        ok: false,
        status: 401,
        json: jest.fn().mockResolvedValue(errorBody),
      });

      const params = {
        ...BASE_PARAMS,
        sku: "ADB153",
        email: "shopper@example.com",
      };
      const response = await action.main(params);

      expect(response.statusCode).toBe(401);
      expect(response.body).toEqual(errorBody);
    });
  });

  describe("When a network error occurs", () => {
    test("Then returns 500 with error message", async () => {
      fetch.mockRejectedValue(new Error("Network failure"));

      const params = {
        ...BASE_PARAMS,
        sku: "ADB153",
        email: "shopper@example.com",
      };
      const response = await action.main(params);

      expect(response.statusCode).toBe(500);
      expect(response.body.success).toBe(false);
    });
  });
});
