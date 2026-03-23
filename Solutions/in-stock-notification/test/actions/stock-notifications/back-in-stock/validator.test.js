const {
  validateData,
} = require("../../../../actions/stock-notifications/back-in-stock/validator");

afterEach(() => {
  jest.clearAllMocks();
  jest.resetModules();
});

describe("Given stock-notifications back-in-stock validator", () => {
  describe("When validateData is defined", () => {
    test("Then is an instance of Function", () => {
      expect(validateData).toBeInstanceOf(Function);
    });
  });

  describe("When data is missing or invalid", () => {
    test("Then returns failure when data is null", () => {
      const result = validateData(null);
      expect(result.success).toBe(false);
      expect(result.message).toBeTruthy();
    });

    test("Then returns failure when data is undefined", () => {
      const result = validateData(undefined);
      expect(result.success).toBe(false);
    });

    test("Then returns failure when data is a string", () => {
      const result = validateData("not-an-object");
      expect(result.success).toBe(false);
    });

    test("Then returns failure when value is missing", () => {
      const result = validateData({});
      expect(result.success).toBe(false);
      expect(result.message).toContain("value");
    });

    test("Then returns failure when value is not an object", () => {
      const result = validateData({ value: "string" });
      expect(result.success).toBe(false);
    });
  });

  describe("When product_id is missing", () => {
    test("Then returns failure when product_id is undefined", () => {
      const result = validateData({ value: { qty: "10" } });
      expect(result.success).toBe(false);
      expect(result.message).toContain("product_id");
    });

    test("Then returns failure when product_id is empty string", () => {
      const result = validateData({ value: { product_id: "", qty: "10" } });
      expect(result.success).toBe(false);
      expect(result.message).toContain("product_id");
    });
  });

  describe("When qty is missing", () => {
    test("Then returns failure when qty is undefined", () => {
      const result = validateData({ value: { product_id: "42" } });
      expect(result.success).toBe(false);
      expect(result.message).toContain("qty");
    });

    test("Then returns failure when qty is empty string", () => {
      const result = validateData({ value: { product_id: "42", qty: "" } });
      expect(result.success).toBe(false);
      expect(result.message).toContain("qty");
    });
  });

  describe("When valid data is provided", () => {
    test("Then returns success with product_id and qty present", () => {
      const result = validateData({ value: { product_id: "42", qty: "10" } });
      expect(result.success).toBe(true);
      expect(result.message).toBeUndefined();
    });

    test("Then returns success when qty is zero (out of stock)", () => {
      const result = validateData({ value: { product_id: "42", qty: "0" } });
      expect(result.success).toBe(true);
    });

    test("Then returns success when qty is a number type", () => {
      const result = validateData({ value: { product_id: "42", qty: 10 } });
      expect(result.success).toBe(true);
    });

    test("Then returns success when _origData is present", () => {
      const result = validateData({
        value: { product_id: "42", qty: "10", is_in_stock: "1" },
        _origData: { is_in_stock: "0" },
      });
      expect(result.success).toBe(true);
    });
  });
});
