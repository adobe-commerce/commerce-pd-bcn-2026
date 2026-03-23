jest.mock("node-fetch");
const fetch = require("node-fetch");

jest.mock("@adobe/aio-lib-state");
const stateLib = require("@adobe/aio-lib-state");

jest.mock("../../../../actions/oauth1a");
const { getClient } = require("../../../../actions/oauth1a");

const action = require("../../../../actions/stock-notifications/scheduler");
const {
  HTTP_OK,
  HTTP_INTERNAL_ERROR,
} = require("../../../../actions/constants");

const BASE_PARAMS = {
  LOG_LEVEL: "silent",
  STOCK_NOTIFICATIONS_API_BASE_URL: "https://notifications.example.com",
  STOCK_NOTIFICATIONS_API_KEY: "test-api-key",
  COMMERCE_BASE_URL: "https://commerce.example.com/rest/",
  STATE_REGION: "amer",
};

let mockState;
let mockCommerceClient;

beforeEach(() => {
  mockCommerceClient = {
    get: jest.fn().mockResolvedValue({ qty: 10 }),
  };
  getClient.mockReturnValue(mockCommerceClient);

  mockState = {
    get: jest.fn().mockResolvedValue(null),
    put: jest.fn().mockResolvedValue(undefined),
  };
  stateLib.init = jest.fn().mockResolvedValue(mockState);

  fetch.mockResolvedValue({
    ok: true,
    status: 200,
    json: jest.fn().mockResolvedValue({
      success: true,
      result: { sent: 1, totalSubscribers: 1 },
    }),
  });
});

afterEach(() => {
  jest.clearAllMocks();
  jest.resetModules();
});

describe("Given stock-notifications scheduler action", () => {
  describe("When method main is defined", () => {
    test("Then is an instance of Function", () => {
      expect(action.main).toBeInstanceOf(Function);
    });
  });

  describe("When there are no tracked SKUs", () => {
    test("Then returns 200 immediately without calling Commerce or notify API", async () => {
      mockState.get.mockResolvedValue(null);

      const response = await action.main(BASE_PARAMS);

      expect(response.statusCode).toBe(HTTP_OK);
      expect(response.body.success).toBe(true);
      expect(mockCommerceClient.get).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
    });

    test("Then returns 200 when tracked-skus is an empty array", async () => {
      mockState.get.mockResolvedValue({ value: [] });

      const response = await action.main(BASE_PARAMS);

      expect(response.statusCode).toBe(HTTP_OK);
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe("When a SKU was already notified (dedup)", () => {
    test("Then skips the SKU and does not call notify endpoint", async () => {
      mockState.get
        .mockResolvedValueOnce({ value: ["ADB153"] }) // tracked-skus
        .mockResolvedValueOnce({ value: "1" }); // notified-ADB153 dedup key

      const response = await action.main(BASE_PARAMS);

      expect(response.statusCode).toBe(HTTP_OK);
      expect(response.body.summary.skipped).toBe(1);
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe("When a SKU is out of stock", () => {
    test("Then skips the notify call", async () => {
      mockState.get
        .mockResolvedValueOnce({ value: ["ADB153"] }) // tracked-skus
        .mockResolvedValueOnce(null); // no dedup key

      mockCommerceClient.get.mockResolvedValue({ qty: 0 });

      const response = await action.main(BASE_PARAMS);

      expect(response.statusCode).toBe(HTTP_OK);
      expect(response.body.summary.skipped).toBe(1);
      expect(fetch).not.toHaveBeenCalled();
    });

    test("Then skips when qty is negative", async () => {
      mockState.get
        .mockResolvedValueOnce({ value: ["ADB153"] })
        .mockResolvedValueOnce(null);

      mockCommerceClient.get.mockResolvedValue({ qty: -1 });

      const response = await action.main(BASE_PARAMS);

      expect(response.body.summary.skipped).toBe(1);
    });
  });

  describe("When a SKU is in stock and not yet notified", () => {
    beforeEach(() => {
      mockState.get
        .mockResolvedValueOnce({ value: ["ADB153"] }) // tracked-skus
        .mockResolvedValueOnce(null); // no dedup key
    });

    test("Then calls the notify endpoint for the SKU", async () => {
      await action.main(BASE_PARAMS);

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/stock-notifications/ADB153/notify"),
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: "Bearer test-api-key",
          }),
        }),
      );
    });

    test("Then writes the dedup key to State after notifying", async () => {
      await action.main(BASE_PARAMS);

      expect(mockState.put).toHaveBeenCalledWith(
        "notified-ADB153",
        "1",
        expect.objectContaining({ ttl: 86_400 }),
      );
    });

    test("Then increments the notified count in the summary", async () => {
      const response = await action.main(BASE_PARAMS);

      expect(response.body.summary.notified).toBe(1);
      expect(response.statusCode).toBe(HTTP_OK);
    });
  });

  describe("When multiple SKUs are tracked", () => {
    test("Then processes each SKU and returns correct summary counts", async () => {
      // tracked-skus call
      mockState.get
        .mockResolvedValueOnce({ value: ["ADB153", "ADB154", "ADB155"] })
        // ADB153: no dedup
        .mockResolvedValueOnce(null)
        // ADB154: already notified
        .mockResolvedValueOnce({ value: "1" })
        // ADB155: no dedup
        .mockResolvedValueOnce(null);

      mockCommerceClient.get
        .mockResolvedValueOnce({ qty: 10 }) // ADB153 in stock
        .mockResolvedValueOnce({ qty: 0 }); // ADB155 out of stock

      const response = await action.main(BASE_PARAMS);

      expect(response.body.summary.notified).toBe(1);
      expect(response.body.summary.skipped).toBe(2);
      expect(response.body.summary.errors).toBe(0);
    });
  });

  describe("When Commerce REST API fails for a SKU", () => {
    test("Then records an error and continues processing remaining SKUs", async () => {
      mockState.get
        .mockResolvedValueOnce({ value: ["ADB153", "ADB154"] })
        .mockResolvedValueOnce(null) // ADB153 dedup
        .mockResolvedValueOnce(null); // ADB154 dedup

      mockCommerceClient.get
        .mockRejectedValueOnce(new Error("Commerce API error"))
        .mockResolvedValueOnce({ qty: 5 });

      const response = await action.main(BASE_PARAMS);

      expect(response.body.summary.errors).toBe(1);
      expect(response.body.summary.notified).toBe(1);
    });
  });

  describe("When the notify API returns an error for a SKU", () => {
    test("Then records an error and continues processing remaining SKUs", async () => {
      mockState.get
        .mockResolvedValueOnce({ value: ["ADB153", "ADB154"] })
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);

      mockCommerceClient.get.mockResolvedValue({ qty: 10 });

      fetch
        .mockResolvedValueOnce({
          ok: false,
          status: 401,
          json: jest
            .fn()
            .mockResolvedValue({ success: false, error: "Unauthorized" }),
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: jest
            .fn()
            .mockResolvedValue({ success: true, result: { sent: 1 } }),
        });

      const response = await action.main(BASE_PARAMS);

      expect(response.body.summary.errors).toBe(1);
      expect(response.body.summary.notified).toBe(1);
    });
  });

  describe("When State dedup read fails for a SKU (fail-open)", () => {
    test("Then proceeds with the notify call for that SKU", async () => {
      mockState.get
        .mockResolvedValueOnce({ value: ["ADB153"] })
        .mockRejectedValueOnce(new Error("State unavailable"));

      const response = await action.main(BASE_PARAMS);

      expect(fetch).toHaveBeenCalled();
      expect(response.body.summary.notified).toBe(1);
    });
  });

  describe("When State dedup write fails after notify", () => {
    test("Then still counts the SKU as notified (best-effort State write)", async () => {
      mockState.get
        .mockResolvedValueOnce({ value: ["ADB153"] })
        .mockResolvedValueOnce(null);
      mockState.put.mockRejectedValue(new Error("State unavailable"));

      const response = await action.main(BASE_PARAMS);

      expect(response.body.summary.notified).toBe(1);
      expect(response.statusCode).toBe(HTTP_OK);
    });
  });

  describe("When State init fails entirely", () => {
    test("Then returns 500 with error message", async () => {
      stateLib.init.mockRejectedValue(new Error("State service down"));

      const response = await action.main(BASE_PARAMS);

      expect(response.statusCode).toBe(HTTP_INTERNAL_ERROR);
      expect(response.body.success).toBe(false);
    });
  });
});
