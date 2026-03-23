/**
 * Extracts and normalises the stock item fields needed for back-in-stock
 * detection from the raw Commerce event payload.
 *
 * @param {object} data - Full event data object ({ value, _origData })
 * @returns {{ productId: string, qty: number, isInStock: boolean, origIsInStock: boolean|undefined }}
 */
function transformData(data) {
  const { value, _origData } = data;

  return {
    // Commerce event encodes product_id as a string — keep as-is for REST lookup
    productId: String(value.product_id),
    // qty arrives as a string-encoded number (e.g. "10")
    qty: Number.parseFloat(value.qty),
    // is_in_stock is "1" (in stock) or "0" (out of stock)
    isInStock: value.is_in_stock === "1",
    // _origData may be absent if no previous state exists
    origIsInStock:
      _origData?.is_in_stock !== undefined
        ? _origData.is_in_stock === "1"
        : undefined,
  };
}

module.exports = {
  transformData,
};
