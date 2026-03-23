jest.mock("@adobe/aio-lib-state");
const stateLib = require("@adobe/aio-lib-state");

const {
  postProcess,
} = require("../../../../actions/stock-notifications/back-in-stock/post");

const BASE_PARAMS = {
  LOG_LEVEL: "silent",
  STATE_REGION: "amer",
};

const TRANSFORMED_DATA = { productId: "42", qty: 10, isInStock: true };
const PRE_PROCESSED = { skip: false, sku: "ADB153" };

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

describe("Given stock-notifications back-in-stock post-processor", () => {
  describe("When postProcess is defined", () => {
    test("Then is an instance of Function", () => {
      expect(postProcess).toBeInstanceOf(Function);
    });
  });

  describe("When send was not successful", () => {
    test("Then does NOT write to State", async () => {
      const sendResult = { success: false, statusCode: 500, message: "Error" };
      await postProcess(
        BASE_PARAMS,
        TRANSFORMED_DATA,
        PRE_PROCESSED,
        sendResult,
      );

      expect(stateLib.init).not.toHaveBeenCalled();
      expect(mockState.put).not.toHaveBeenCalled();
    });
  });

  describe("When send was successful", () => {
    const SUCCESS_RESULT = {
      success: true,
      result: { sent: 2, totalSubscribers: 2 },
    };

    test("Then writes the deduplication key to State", async () => {
      await postProcess(
        BASE_PARAMS,
        TRANSFORMED_DATA,
        PRE_PROCESSED,
        SUCCESS_RESULT,
      );

      expect(stateLib.init).toHaveBeenCalledWith({ region: "amer" });
      expect(mockState.put).toHaveBeenCalledWith("notified-ADB153", "1", {
        ttl: 86_400,
      });
    });

    test("Then uses the sanitised SKU as the State key", async () => {
      const preProcessed = { skip: false, sku: "SKU:WITH:COLONS" };
      await postProcess(
        BASE_PARAMS,
        TRANSFORMED_DATA,
        preProcessed,
        SUCCESS_RESULT,
      );

      expect(mockState.put).toHaveBeenCalledWith(
        "notified-SKU_WITH_COLONS",
        "1",
        expect.any(Object),
      );
    });

    test("Then sets TTL to 86400 seconds (24 hours)", async () => {
      await postProcess(
        BASE_PARAMS,
        TRANSFORMED_DATA,
        PRE_PROCESSED,
        SUCCESS_RESULT,
      );

      const [, , options] = mockState.put.mock.calls[0];
      expect(options.ttl).toBe(86_400);
    });

    test("Then resolves without error when State write fails (best-effort)", async () => {
      mockState.put.mockRejectedValue(new Error("State unavailable"));

      await expect(
        postProcess(
          BASE_PARAMS,
          TRANSFORMED_DATA,
          PRE_PROCESSED,
          SUCCESS_RESULT,
        ),
      ).resolves.toBeUndefined();
    });

    test("Then uses STATE_REGION from params", async () => {
      const params = { ...BASE_PARAMS, STATE_REGION: "emea" };
      await postProcess(
        params,
        TRANSFORMED_DATA,
        PRE_PROCESSED,
        SUCCESS_RESULT,
      );

      expect(stateLib.init).toHaveBeenCalledWith({ region: "emea" });
    });

    test("Then defaults STATE_REGION to 'amer' when not set", async () => {
      const { STATE_REGION: _, ...paramsWithoutRegion } = BASE_PARAMS;
      await postProcess(
        paramsWithoutRegion,
        TRANSFORMED_DATA,
        PRE_PROCESSED,
        SUCCESS_RESULT,
      );

      expect(stateLib.init).toHaveBeenCalledWith({ region: "amer" });
    });
  });
});
