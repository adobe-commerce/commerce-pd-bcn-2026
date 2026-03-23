jest.mock("node-fetch");
const fetch = require("node-fetch");

jest.mock("@adobe/aio-lib-state");
const stateLib = require("@adobe/aio-lib-state");

const action = require("../../../../actions/stock-notifications/subscribe");
const { HTTP_BAD_REQUEST, HTTP_OK } = require("../../../../actions/constants");

const BASE_PARAMS = {
  LOG_LEVEL: "silent",
  STOCK_NOTIFICATIONS_API_BASE_URL: "https://notifications.example.com",
  STOCK_NOTIFICATIONS_API_KEY: "test-api-key",
  STATE_REGION: "amer",
};

let mockState;

beforeEach(() => {
  mockState = {
    get: jest.fn().mockResolvedValue(null),
    put: jest.fn().mockResolvedValue(undefined),
  };
  stateLib.init = jest.fn().mockResolvedValue(mockState);
});

afterEach(() => {
  jest.clearAllMocks();
  jest.resetModules();
});

describe("Given stock-notifications subscribe action", () => {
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

  describe("When a valid subscribe request is received", () => {
    test("Then calls external API with subscribed: true", async () => {
      const externalBody = {
        success: true,
        result: {
          sku: "ADB153",
          email: "shopper@example.com",
          subscribed: true,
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
            subscribed: true,
          }),
          headers: expect.objectContaining({
            Authorization: "Bearer test-api-key",
            "Content-Type": "application/json",
          }),
        }),
      );
      expect(response.statusCode).toBe(200);
      expect(response.body).toEqual(externalBody);
    });

    test("Then adds the SKU to tracked-skus State on success", async () => {
      fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue({ success: true, result: {} }),
      });
      mockState.get.mockResolvedValue(null);

      const params = {
        ...BASE_PARAMS,
        sku: "ADB153",
        email: "shopper@example.com",
      };
      await action.main(params);

      expect(mockState.put).toHaveBeenCalledWith(
        "tracked-skus",
        expect.arrayContaining(["ADB153"]),
      );
    });

    test("Then does not duplicate SKU if already in tracked-skus", async () => {
      fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue({ success: true, result: {} }),
      });
      mockState.get.mockResolvedValue({ value: ["ADB153"] });

      const params = {
        ...BASE_PARAMS,
        sku: "ADB153",
        email: "shopper@example.com",
      };
      await action.main(params);

      expect(mockState.put).not.toHaveBeenCalled();
    });
  });

  describe("When State write fails", () => {
    test("Then still returns the external API response (best-effort State)", async () => {
      const externalBody = { success: true, result: {} };
      fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue(externalBody),
      });
      mockState.put.mockRejectedValue(new Error("State unavailable"));

      const params = {
        ...BASE_PARAMS,
        sku: "ADB153",
        email: "shopper@example.com",
      };
      const response = await action.main(params);

      expect(response.statusCode).toBe(200);
      expect(response.body).toEqual(externalBody);
    });
  });

  describe("When the external API returns an error", () => {
    test("Then surfaces the error response to the caller", async () => {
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
      expect(mockState.put).not.toHaveBeenCalled();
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
