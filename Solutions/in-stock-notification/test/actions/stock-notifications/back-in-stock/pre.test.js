jest.mock("@adobe/aio-lib-state");
const stateLib = require("@adobe/aio-lib-state");

jest.mock("../../../../actions/oauth1a");
const { getClient } = require("../../../../actions/oauth1a");

const {
  preProcess,
  buildNotifiedKey,
} = require("../../../../actions/stock-notifications/back-in-stock/pre");

const BASE_PARAMS = {
  LOG_LEVEL: "silent",
  COMMERCE_BASE_URL: "https://commerce.example.com/rest/",
  STATE_REGION: "amer",
};

let mockState;
let mockClient;

beforeEach(() => {
  mockClient = {
    get: jest.fn().mockResolvedValue({ items: [{ sku: "ADB153" }] }),
  };
  getClient.mockReturnValue(mockClient);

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

describe("Given stock-notifications back-in-stock pre-processor", () => {
  describe("When buildNotifiedKey is called", () => {
    test("Then prefixes the key with 'notified-'", () => {
      expect(buildNotifiedKey("ADB153")).toBe("notified-ADB153");
    });

    test("Then sanitises colons in the SKU", () => {
      expect(buildNotifiedKey("SKU:123")).toBe("notified-SKU_123");
    });

    test("Then sanitises slashes in the SKU", () => {
      expect(buildNotifiedKey("SKU/123")).toBe("notified-SKU_123");
    });

    test("Then preserves hyphens, underscores, and dots", () => {
      expect(buildNotifiedKey("MY-SKU_1.0")).toBe("notified-MY-SKU_1.0");
    });
  });

  describe("When the product is not in stock", () => {
    test("Then skips when qty is 0", async () => {
      const data = {
        productId: "42",
        qty: 0,
        isInStock: false,
        origIsInStock: undefined,
      };
      const result = await preProcess(BASE_PARAMS, data);
      expect(result.skip).toBe(true);
      expect(mockClient.get).not.toHaveBeenCalled();
    });

    test("Then skips when qty is negative", async () => {
      const data = {
        productId: "42",
        qty: -1,
        isInStock: false,
        origIsInStock: undefined,
      };
      const result = await preProcess(BASE_PARAMS, data);
      expect(result.skip).toBe(true);
    });

    test("Then skips when isInStock is false even if qty > 0", async () => {
      const data = {
        productId: "42",
        qty: 5,
        isInStock: false,
        origIsInStock: undefined,
      };
      const result = await preProcess(BASE_PARAMS, data);
      expect(result.skip).toBe(true);
    });
  });

  describe("When the product was already in stock (no transition)", () => {
    test("Then skips when origIsInStock is true", async () => {
      const data = {
        productId: "42",
        qty: 10,
        isInStock: true,
        origIsInStock: true,
      };
      const result = await preProcess(BASE_PARAMS, data);
      expect(result.skip).toBe(true);
      expect(mockClient.get).not.toHaveBeenCalled();
    });
  });

  describe("When the product transitions to in-stock", () => {
    const IN_STOCK_DATA = {
      productId: "42",
      qty: 10,
      isInStock: true,
      origIsInStock: false,
    };

    test("Then resolves SKU from Commerce REST API", async () => {
      const result = await preProcess(BASE_PARAMS, IN_STOCK_DATA);
      expect(mockClient.get).toHaveBeenCalledWith(
        expect.stringContaining("products?"),
      );
      expect(result.skip).toBe(false);
      expect(result.sku).toBe("ADB153");
    });

    test("Then checks State for deduplication", async () => {
      await preProcess(BASE_PARAMS, IN_STOCK_DATA);
      expect(stateLib.init).toHaveBeenCalledWith({ region: "amer" });
      expect(mockState.get).toHaveBeenCalledWith("notified-ADB153");
    });

    test("Then returns skip: false and the resolved SKU when not deduplicated", async () => {
      mockState.get.mockResolvedValue(null);
      const result = await preProcess(BASE_PARAMS, IN_STOCK_DATA);
      expect(result).toEqual({ skip: false, sku: "ADB153" });
    });

    test("Then skips when SKU was already notified within dedup window", async () => {
      mockState.get.mockResolvedValue({ value: "1" });
      const result = await preProcess(BASE_PARAMS, IN_STOCK_DATA);
      expect(result.skip).toBe(true);
      expect(result.reason).toContain("ADB153");
    });

    test("Then proceeds (fail-open) when State check throws", async () => {
      mockState.get.mockRejectedValue(new Error("State unavailable"));
      const result = await preProcess(BASE_PARAMS, IN_STOCK_DATA);
      expect(result.skip).toBe(false);
      expect(result.sku).toBe("ADB153");
    });

    test("Then throws when Commerce REST API returns no items", async () => {
      mockClient.get.mockResolvedValue({ items: [] });
      await expect(preProcess(BASE_PARAMS, IN_STOCK_DATA)).rejects.toThrow(
        "SKU resolution failed",
      );
    });

    test("Then throws when Commerce REST API call fails", async () => {
      mockClient.get.mockRejectedValue(new Error("Network error"));
      await expect(preProcess(BASE_PARAMS, IN_STOCK_DATA)).rejects.toThrow(
        "SKU resolution failed",
      );
    });
  });

  describe("When origIsInStock is undefined (first-time stock record)", () => {
    test("Then proceeds with notification (no previous state to compare)", async () => {
      const data = {
        productId: "42",
        qty: 10,
        isInStock: true,
        origIsInStock: undefined,
      };
      const result = await preProcess(BASE_PARAMS, data);
      expect(result.skip).toBe(false);
      expect(result.sku).toBe("ADB153");
    });
  });
});
