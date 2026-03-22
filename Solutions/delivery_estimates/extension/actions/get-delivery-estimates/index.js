import {
  getInstrumentationHelpers,
  instrumentEntrypoint,
} from "@adobe/aio-lib-telemetry";
import got from "got";

import { HTTP_OK } from "../../lib/http.js";
import { nonEmpty } from "../../lib/params.js";
import { checkoutMetrics } from "../checkout-metrics.js";
import { telemetryConfig } from "../telemetry.js";

const ESTIMATES_API_URL =
  "https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/shipping/estimates";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Content-Type": "application/json",
};

/**
 * Returns today's date in YYYY-MM-DD format (UTC).
 *
 * @returns {string}
 */
function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Parses the SHIPPING_CARRIERS_CONFIG param into an array of { code, service_levels }.
 * Returns an empty array on parse failure.
 *
 * @param {string} raw - JSON string
 * @param {object} logger
 * @returns {Array<{ code: string, service_levels: string[] }>}
 */
function parseCarriersConfig(raw, logger) {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new TypeError("SHIPPING_CARRIERS_CONFIG must be a JSON array");
    }
    return parsed;
  } catch (err) {
    logger.error(`Failed to parse SHIPPING_CARRIERS_CONFIG: ${err.message}`);
    return [];
  }
}

/**
 * Public web action: returns the best (fastest) delivery estimate for a given destination.
 * Used by the storefront on the Product Detail Page and for checkout estimate refreshes.
 *
 * Query parameters (all optional — falls back to DEFAULT_DESTINATION_* env vars):
 *   country_code  ISO 3166-1 alpha-2 (e.g. "US")
 *   postal_code   Postal / ZIP code   (e.g. "10001")
 *   city          City name           (e.g. "New York")
 *
 * Response: { best_estimation: { carrier_code, delivery_date, transit_days } }
 *           { best_estimation: null, error: "..." }  on failure
 *
 * @param {object} params - action input parameters (includes query string params)
 * @returns {Promise<{ statusCode: number, headers: object, body: string }>}
 */
async function getDeliveryEstimates(params) {
  const { logger } = getInstrumentationHelpers();

  logger.debug("Starting get-delivery-estimates");

  try {
    // Validate required configuration env vars
    const requiredConfig = [
      "SHIPPING_ESTIMATES_API_KEY",
      "SHIPPING_ORIGIN_COUNTRY_CODE",
      "SHIPPING_ORIGIN_POSTAL_CODE",
      "SHIPPING_ORIGIN_CITY",
      "SHIPPING_CARRIERS_CONFIG",
    ];
    const missing = requiredConfig.filter((k) => !nonEmpty(k, params[k]));
    if (missing.length > 0) {
      logger.error(`Missing required configuration: ${missing.join(", ")}`);
      checkoutMetrics.deliveryEstimatesCounter.add(1, {
        status: "error",
        error_code: "missing_config",
      });
      return {
        statusCode: 500,
        headers: CORS_HEADERS,
        body: JSON.stringify({
          best_estimation: null,
          error: "Service configuration error",
        }),
      };
    }

    // Resolve destination — query params override default destination
    const countryCode = nonEmpty("country_code", params.country_code)
      ? params.country_code
      : params.DEFAULT_DESTINATION_COUNTRY_CODE;

    const postalCode = nonEmpty("postal_code", params.postal_code)
      ? params.postal_code
      : params.DEFAULT_DESTINATION_POSTAL_CODE;

    const city = nonEmpty("city", params.city)
      ? params.city
      : params.DEFAULT_DESTINATION_CITY;

    if (!(countryCode && postalCode && city)) {
      logger.error(
        "Destination could not be resolved — check DEFAULT_DESTINATION_* env vars",
      );
      checkoutMetrics.deliveryEstimatesCounter.add(1, {
        status: "error",
        error_code: "missing_destination",
      });
      return {
        statusCode: 400,
        headers: CORS_HEADERS,
        body: JSON.stringify({
          best_estimation: null,
          error: "Destination is required (country_code, postal_code, city)",
        }),
      };
    }

    const origin = {
      country_code: params.SHIPPING_ORIGIN_COUNTRY_CODE,
      postal_code: params.SHIPPING_ORIGIN_POSTAL_CODE,
      city: params.SHIPPING_ORIGIN_CITY,
    };

    const destination = {
      country_code: countryCode,
      postal_code: postalCode,
      city,
    };

    const carriersConfig = parseCarriersConfig(
      params.SHIPPING_CARRIERS_CONFIG,
      logger,
    );

    const allCarrierCodes = carriersConfig.map((c) => c.code);
    const allServiceLevels = [
      ...new Set(carriersConfig.flatMap((c) => c.service_levels ?? [])),
    ];

    logger.info(
      `Fetching estimates for destination: ${countryCode} ${postalCode}`,
    );

    let bestEstimation = null;

    try {
      const response = await got
        .post(ESTIMATES_API_URL, {
          headers: {
            Authorization: `Bearer ${params.SHIPPING_ESTIMATES_API_KEY}`,
            "Content-Type": "application/json",
          },
          json: {
            origin,
            destination,
            ship_date: todayUtc(),
            carriers: allCarrierCodes,
            service_levels: allServiceLevels,
          },
          responseType: "json",
          timeout: { request: 4000 },
        })
        .json();

      bestEstimation = response.best_estimation ?? null;
    } catch (err) {
      logger.warn(`Shipping Estimates API call failed: ${err.message}`);
      checkoutMetrics.deliveryEstimatesCounter.add(1, {
        status: "error",
        error_code: "api_failure",
      });
      return {
        statusCode: 503,
        headers: CORS_HEADERS,
        body: JSON.stringify({
          best_estimation: null,
          error: "Service temporarily unavailable",
        }),
      };
    }

    logger.info(
      `Best estimation: ${bestEstimation?.carrier_code} — ${bestEstimation?.delivery_date}`,
    );

    checkoutMetrics.deliveryEstimatesCounter.add(1, { status: "success" });

    return {
      statusCode: HTTP_OK,
      headers: CORS_HEADERS,
      body: JSON.stringify({ best_estimation: bestEstimation }),
    };
  } catch (err) {
    logger.error(`Unexpected error in get-delivery-estimates: ${err.message}`);
    checkoutMetrics.deliveryEstimatesCounter.add(1, {
      status: "error",
      error_code: "exception",
    });
    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({
        best_estimation: null,
        error: "Internal server error",
      }),
    };
  }
}

export const main = instrumentEntrypoint(getDeliveryEstimates, {
  ...telemetryConfig,
  isSuccessful: (result) =>
    result?.statusCode === HTTP_OK && result?.body !== undefined,
});
