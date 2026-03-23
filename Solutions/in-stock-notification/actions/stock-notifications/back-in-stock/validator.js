/**
 * Validates the stock item event data received from the Commerce consumer.
 *
 * @param {object} data - Full event data object ({ value, _origData })
 * @returns {{ success: boolean, message?: string }} validation result
 */
function validateData(data) {
  if (!data || typeof data !== "object") {
    return { success: false, message: "Missing or invalid event data" };
  }

  const { value } = data;

  if (!value || typeof value !== "object") {
    return {
      success: false,
      message: "Missing value object in event data",
    };
  }

  if (value.product_id === undefined || value.product_id === "") {
    return {
      success: false,
      message: "Missing required field: value.product_id",
    };
  }

  if (value.qty === undefined || value.qty === "") {
    return {
      success: false,
      message: "Missing required field: value.qty",
    };
  }

  return { success: true };
}

module.exports = {
  validateData,
};
