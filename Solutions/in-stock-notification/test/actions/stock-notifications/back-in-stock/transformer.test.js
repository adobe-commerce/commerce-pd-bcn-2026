const {
  transformData,
} = require("../../../../actions/stock-notifications/back-in-stock/transformer");

afterEach(() => {
  jest.clearAllMocks();
  jest.resetModules();
});

describe("Given stock-notifications back-in-stock transformer", () => {
  describe("When transformData is defined", () => {
    test("Then is an instance of Function", () => {
      expect(transformData).toBeInstanceOf(Function);
    });
  });

  describe("When valid data is provided", () => {
    const BASE_DATA = {
      value: {
        product_id: "42",
        qty: "10",
        is_in_stock: "1",
      },
    };

    test("Then converts product_id to a string", () => {
      const result = transformData(BASE_DATA);
      expect(result.productId).toBe("42");
      expect(typeof result.productId).toBe("string");
    });

    test("Then parses qty as a float", () => {
      const result = transformData(BASE_DATA);
      expect(result.qty).toBe(10);
      expect(typeof result.qty).toBe("number");
    });

    test("Then parses fractional qty correctly", () => {
      const result = transformData({
        value: { ...BASE_DATA.value, qty: "5.5" },
      });
      expect(result.qty).toBe(5.5);
    });

    test("Then sets isInStock to true when is_in_stock is '1'", () => {
      const result = transformData(BASE_DATA);
      expect(result.isInStock).toBe(true);
    });

    test("Then sets isInStock to false when is_in_stock is '0'", () => {
      const result = transformData({
        value: { ...BASE_DATA.value, is_in_stock: "0" },
      });
      expect(result.isInStock).toBe(false);
    });

    test("Then sets isInStock to false when is_in_stock is absent", () => {
      const { is_in_stock: _, ...valueWithoutFlag } = BASE_DATA.value;
      const result = transformData({ value: valueWithoutFlag });
      expect(result.isInStock).toBe(false);
    });

    test("Then sets origIsInStock to undefined when _origData is absent", () => {
      const result = transformData(BASE_DATA);
      expect(result.origIsInStock).toBeUndefined();
    });

    test("Then sets origIsInStock to true when _origData.is_in_stock is '1'", () => {
      const result = transformData({
        ...BASE_DATA,
        _origData: { is_in_stock: "1" },
      });
      expect(result.origIsInStock).toBe(true);
    });

    test("Then sets origIsInStock to false when _origData.is_in_stock is '0'", () => {
      const result = transformData({
        ...BASE_DATA,
        _origData: { is_in_stock: "0" },
      });
      expect(result.origIsInStock).toBe(false);
    });

    test("Then sets origIsInStock to undefined when _origData lacks is_in_stock", () => {
      const result = transformData({
        ...BASE_DATA,
        _origData: { qty: "0" },
      });
      expect(result.origIsInStock).toBeUndefined();
    });
  });

  describe("When product_id is numeric", () => {
    test("Then coerces it to a string", () => {
      const result = transformData({ value: { product_id: 42, qty: "5" } });
      expect(result.productId).toBe("42");
      expect(typeof result.productId).toBe("string");
    });
  });
});
