jest.mock("node-fetch");
const fetch = require("node-fetch");

const {
  sendData,
} = require("../../../../actions/stock-notifications/back-in-stock/sender");
const { HTTP_INTERNAL_ERROR } = require("../../../../actions/constants");

const BASE_PARAMS = {
  LOG_LEVEL: "silent",
  STOCK_NOTIFICATIONS_API_BASE_URL: "https://notifications.example.com",
  STOCK_NOTIFICATIONS_API_KEY: "test-api-key",
};

const PRE_PROCESSED = { skip: false, sku: "ADB153" };
const TRANSFORMED_DATA = { productId: "42", qty: 10, isInStock: true };

afterEach(() => {
  jest.clearAllMocks();
  jest.resetModules();
});

describe("Given stock-notifications back-in-stock sender", () => {
  describe("When sendData is defined", () => {
    test("Then is an instance of Function", () => {
      expect(sendData).toBeInstanceOf(Function);
    });
  });

  describe("When a valid notify call succeeds", () => {
    test("Then calls the correct notify endpoint with Bearer auth", async () => {
      fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue({
          success: true,
          result: { sent: 3, totalSubscribers: 3 },
        }),
      });

      await sendData(BASE_PARAMS, TRANSFORMED_DATA, PRE_PROCESSED);

      expect(fetch).toHaveBeenCalledWith(
        "https://notifications.example.com/api/stock-notifications/ADB153/notify",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: "Bearer test-api-key",
          }),
        }),
      );
    });

    test("Then returns success: true with the result payload", async () => {
      const notifyResult = { sent: 3, totalSubscribers: 3 };
      fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: jest
          .fn()
          .mockResolvedValue({ success: true, result: notifyResult }),
      });

      const response = await sendData(
        BASE_PARAMS,
        TRANSFORMED_DATA,
        PRE_PROCESSED,
      );

      expect(response.success).toBe(true);
      expect(response.result).toEqual(notifyResult);
    });

    test("Then URL-encodes SKUs with special characters", async () => {
      fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue({ success: true, result: {} }),
      });

      const preProcessed = { skip: false, sku: "ADB/153" };
      await sendData(BASE_PARAMS, TRANSFORMED_DATA, preProcessed);

      const [url] = fetch.mock.calls[0];
      expect(url).toContain("ADB%2F153");
    });

    test("Then strips trailing slash from base URL", async () => {
      fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue({ success: true, result: {} }),
      });

      const params = {
        ...BASE_PARAMS,
        STOCK_NOTIFICATIONS_API_BASE_URL: "https://notifications.example.com/",
      };
      await sendData(params, TRANSFORMED_DATA, PRE_PROCESSED);

      const [url] = fetch.mock.calls[0];
      expect(url).not.toContain("//api");
    });
  });

  describe("When the external API returns an error response", () => {
    test("Then returns success: false with the error status code", async () => {
      fetch.mockResolvedValue({
        ok: false,
        status: 403,
        json: jest
          .fn()
          .mockResolvedValue({ success: false, error: "Invalid API key" }),
      });

      const response = await sendData(
        BASE_PARAMS,
        TRANSFORMED_DATA,
        PRE_PROCESSED,
      );

      expect(response.success).toBe(false);
      expect(response.statusCode).toBe(403);
    });

    test("Then returns success: false when body.success is false even with ok:true", async () => {
      fetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: jest
          .fn()
          .mockResolvedValue({ success: false, error: "Unknown error" }),
      });

      const response = await sendData(
        BASE_PARAMS,
        TRANSFORMED_DATA,
        PRE_PROCESSED,
      );

      expect(response.success).toBe(false);
    });

    test("Then includes the error message from the API body", async () => {
      fetch.mockResolvedValue({
        ok: false,
        status: 401,
        json: jest
          .fn()
          .mockResolvedValue({ success: false, error: "Unauthorized" }),
      });

      const response = await sendData(
        BASE_PARAMS,
        TRANSFORMED_DATA,
        PRE_PROCESSED,
      );

      expect(response.message).toBe("Unauthorized");
    });
  });

  describe("When a network error occurs", () => {
    test("Then returns success: false with HTTP 500 status", async () => {
      fetch.mockRejectedValue(new Error("ECONNREFUSED"));

      const response = await sendData(
        BASE_PARAMS,
        TRANSFORMED_DATA,
        PRE_PROCESSED,
      );

      expect(response.success).toBe(false);
      expect(response.statusCode).toBe(HTTP_INTERNAL_ERROR);
    });

    test("Then includes the network error message", async () => {
      fetch.mockRejectedValue(new Error("Network failure"));

      const response = await sendData(
        BASE_PARAMS,
        TRANSFORMED_DATA,
        PRE_PROCESSED,
      );

      expect(response.message).toBe("Network failure");
    });
  });
});
