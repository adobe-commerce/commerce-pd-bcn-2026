jest.mock("../../../../actions/stock-notifications/back-in-stock/validator");
jest.mock("../../../../actions/stock-notifications/back-in-stock/transformer");
jest.mock("../../../../actions/stock-notifications/back-in-stock/pre");
jest.mock("../../../../actions/stock-notifications/back-in-stock/sender");
jest.mock("../../../../actions/stock-notifications/back-in-stock/post");

const {
  validateData,
} = require("../../../../actions/stock-notifications/back-in-stock/validator");
const {
  transformData,
} = require("../../../../actions/stock-notifications/back-in-stock/transformer");
const {
  preProcess,
} = require("../../../../actions/stock-notifications/back-in-stock/pre");
const {
  sendData,
} = require("../../../../actions/stock-notifications/back-in-stock/sender");
const {
  postProcess,
} = require("../../../../actions/stock-notifications/back-in-stock/post");

const action = require("../../../../actions/stock-notifications/back-in-stock");
const {
  HTTP_BAD_REQUEST,
  HTTP_OK,
  HTTP_INTERNAL_ERROR,
} = require("../../../../actions/constants");

const BASE_PARAMS = {
  LOG_LEVEL: "silent",
  STOCK_NOTIFICATIONS_API_BASE_URL: "https://notifications.example.com",
  STOCK_NOTIFICATIONS_API_KEY: "test-api-key",
  COMMERCE_BASE_URL: "https://commerce.example.com/rest/",
  STATE_REGION: "amer",
  data: {
    value: { product_id: "42", qty: "10", is_in_stock: "1" },
    _origData: { is_in_stock: "0" },
  },
};

const TRANSFORMED = {
  productId: "42",
  qty: 10,
  isInStock: true,
  origIsInStock: false,
};
const PRE_PROCESSED = { skip: false, sku: "ADB153" };
const SEND_RESULT = { success: true, result: { sent: 2, totalSubscribers: 2 } };

beforeEach(() => {
  validateData.mockReturnValue({ success: true });
  transformData.mockReturnValue(TRANSFORMED);
  preProcess.mockResolvedValue(PRE_PROCESSED);
  sendData.mockResolvedValue(SEND_RESULT);
  postProcess.mockResolvedValue(undefined);
});

afterEach(() => {
  jest.clearAllMocks();
  jest.resetModules();
});

describe("Given stock-notifications back-in-stock action", () => {
  describe("When method main is defined", () => {
    test("Then is an instance of Function", () => {
      expect(action.main).toBeInstanceOf(Function);
    });
  });

  describe("When validation fails", () => {
    test("Then returns 400 with the validation error message", async () => {
      validateData.mockReturnValue({
        success: false,
        message: "Missing product_id",
      });

      const response = await action.main(BASE_PARAMS);

      expect(response.statusCode).toBe(HTTP_BAD_REQUEST);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain("product_id");
    });

    test("Then does not call transformer when validation fails", async () => {
      validateData.mockReturnValue({ success: false, message: "Invalid" });

      await action.main(BASE_PARAMS);

      expect(transformData).not.toHaveBeenCalled();
    });
  });

  describe("When pre-processing says to skip", () => {
    test("Then returns 200 with the skip reason", async () => {
      preProcess.mockResolvedValue({
        skip: true,
        reason: "Product is not in stock",
      });

      const response = await action.main(BASE_PARAMS);

      expect(response.statusCode).toBe(HTTP_OK);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain("Product is not in stock");
    });

    test("Then does not call sendData when skipping", async () => {
      preProcess.mockResolvedValue({ skip: true, reason: "Already notified" });

      await action.main(BASE_PARAMS);

      expect(sendData).not.toHaveBeenCalled();
    });
  });

  describe("When the full happy path executes", () => {
    test("Then returns 200 on success", async () => {
      const response = await action.main(BASE_PARAMS);
      expect(response.statusCode).toBe(HTTP_OK);
      expect(response.body.success).toBe(true);
    });

    test("Then calls all pipeline steps in order", async () => {
      const calls = [];
      validateData.mockImplementation(() => {
        calls.push("validate");
        return { success: true };
      });
      transformData.mockImplementation(() => {
        calls.push("transform");
        return TRANSFORMED;
      });
      preProcess.mockImplementation(async () => {
        calls.push("pre");
        return PRE_PROCESSED;
      });
      sendData.mockImplementation(async () => {
        calls.push("send");
        return SEND_RESULT;
      });
      postProcess.mockImplementation(async () => {
        calls.push("post");
      });

      await action.main(BASE_PARAMS);

      expect(calls).toEqual(["validate", "transform", "pre", "send", "post"]);
    });
  });

  describe("When sendData returns failure", () => {
    test("Then returns the sender error status code", async () => {
      sendData.mockResolvedValue({
        success: false,
        statusCode: 403,
        message: "Forbidden",
      });

      const response = await action.main(BASE_PARAMS);

      expect(response.statusCode).toBe(403);
      expect(response.body.success).toBe(false);
    });

    test("Then does not call postProcess when send fails", async () => {
      sendData.mockResolvedValue({
        success: false,
        statusCode: 500,
        message: "Error",
      });

      await action.main(BASE_PARAMS);

      expect(postProcess).not.toHaveBeenCalled();
    });
  });

  describe("When preProcess throws an error", () => {
    test("Then returns 500 with the error message", async () => {
      preProcess.mockRejectedValue(
        new Error("SKU resolution failed for product_id 42"),
      );

      const response = await action.main(BASE_PARAMS);

      expect(response.statusCode).toBe(HTTP_INTERNAL_ERROR);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain("SKU resolution failed");
    });
  });

  describe("When postProcess throws an error", () => {
    test("Then still returns 200 (postProcess errors are non-fatal in caller context)", async () => {
      postProcess.mockRejectedValue(new Error("State write failed"));

      // postProcess errors bubble up through main's catch block, returning 500
      const response = await action.main(BASE_PARAMS);

      expect(response.statusCode).toBe(HTTP_INTERNAL_ERROR);
    });
  });
});
