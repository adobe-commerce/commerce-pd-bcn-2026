import {
  getInstrumentationHelpers,
  instrumentEntrypoint,
} from "@adobe/aio-lib-telemetry";
import got from "got";

import {
  webhookErrorResponse,
  webhookVerify,
} from "../../lib/adobe-commerce.js";
import { HTTP_OK } from "../../lib/http.js";
import { nonEmpty } from "../../lib/params.js";
import { checkoutMetrics } from "../checkout-metrics.js";
import { isWebhookSuccessful, telemetryConfig } from "../telemetry.js";

const ESTIMATES_API_URL =
  "https://pd-bcn-2026-dummy-apis.apimesh-adobe-test.workers.dev/api/shipping/estimates";

/**
 * Calls the Shipping Estimates API and returns the estimates array.
 * Returns null on any failure (graceful degradation — see BR-2).
 *
 * @param {object} options
 * @param {object} options.origin - { country_code, postal_code, city }
 * @param {object} options.destination - { country_code, postal_code, city }
 * @param {string} options.shipDate - YYYY-MM-DD
 * @param {string[]} options.carriers - carrier code strings
 * @param {string[]} options.serviceLevels - service level strings
 * @param {string} options.apiKey - Bearer token
 * @param {object} options.logger
 * @returns {Promise<Array|null>}
 */
async function fetchEstimates({
  origin,
  destination,
  shipDate,
  carriers,
  serviceLevels,
  apiKey,
  logger,
}) {
  try {
    const response = await got
      .post(ESTIMATES_API_URL, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        json: {
          origin,
          destination,
          ship_date: shipDate,
          carriers,
          service_levels: serviceLevels,
        },
        responseType: "json",
        timeout: { request: 4000 },
      })
      .json();

    return response.estimates ?? null;
  } catch (err) {
    logger.warn(`Shipping Estimates API call failed: ${err.message}`);
    return null;
  }
}

/**
 * Builds the additional_data array for a shipping operation from matched estimates.
 *
 * @param {Array|null} estimates - full estimates array from the API
 * @param {string} carrierCode - carrier code to match
 * @param {string} serviceLevel - service level to match
 * @returns {Array} additional_data key-value pairs
 */
function buildEstimateAdditionalData(estimates, carrierCode, serviceLevel) {
  if (!estimates) {
    return [{ key: "estimated_delivery_date", value: null }];
  }

  const serviceCode = `${carrierCode}_${serviceLevel}`;
  const match = estimates.find((e) => e.service_code === serviceCode);

  if (!match) {
    return [{ key: "estimated_delivery_date", value: null }];
  }

  return [
    { key: "estimated_delivery_date", value: match.delivery_date },
    { key: "estimated_transit_days", value: String(match.transit_days) },
    { key: "safe_delivery_date", value: match.safe_delivery_date },
    { key: "cutoff_datetime_utc", value: match.cutoff_datetime_utc },
  ];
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
 * Returns today's date in YYYY-MM-DD format (UTC).
 *
 * @returns {string}
 */
function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Webhook action: returns out-of-process shipping methods enriched with delivery estimates.
 * Registered in Commerce Admin as:
 *   Method: plugin.out_of_process_shipping_methods.api.shipping_rate_repository.get_rates
 *   Type:   after
 *
 * @param {object} params - action input parameters
 * @returns {Promise<{ statusCode: number, body: string }>}
 * @see https://developer.adobe.com/commerce/extensibility/starter-kit/checkout/shipping-use-cases/
 */
async function shippingMethods(params) {
  const { logger } = getInstrumentationHelpers();

  logger.debug("Starting shipping methods with delivery estimates");

  try {
    const { success, error } = webhookVerify(params);
    if (!success) {
      logger.error(`Webhook verification failed: ${error}`);
      checkoutMetrics.shippingMethodsCounter.add(1, {
        status: "error",
        error_code: "verification_failed",
      });
      return webhookErrorResponse(
        `Failed to verify the webhook signature: ${error}`,
      );
    }

    const payload = JSON.parse(atob(params.__ow_body));
    const { rateRequest: request } = payload;

    const {
      dest_country_id: destCountryId = "US",
      dest_postcode: destPostcode = "",
      dest_city: destCity = "",
    } = request;

    logger.info(
      `Rate request for destination: ${destCountryId} ${destPostcode}`,
    );

    // Validate required env inputs
    const requiredParams = [
      "SHIPPING_ESTIMATES_API_KEY",
      "SHIPPING_ORIGIN_COUNTRY_CODE",
      "SHIPPING_ORIGIN_POSTAL_CODE",
      "SHIPPING_ORIGIN_CITY",
      "SHIPPING_CARRIERS_CONFIG",
    ];
    const missing = requiredParams.filter((k) => !nonEmpty(k, params[k]));
    if (missing.length > 0) {
      logger.error(`Missing required params: ${missing.join(", ")}`);
      checkoutMetrics.shippingMethodsCounter.add(1, {
        status: "error",
        error_code: "missing_params",
      });
      return webhookErrorResponse(
        `Missing required configuration: ${missing.join(", ")}`,
      );
    }

    const origin = {
      country_code: params.SHIPPING_ORIGIN_COUNTRY_CODE,
      postal_code: params.SHIPPING_ORIGIN_POSTAL_CODE,
      city: params.SHIPPING_ORIGIN_CITY,
    };

    const destination = {
      country_code: destCountryId,
      postal_code: destPostcode,
      city: destCity || params.SHIPPING_ORIGIN_CITY,
    };

    const carriersConfig = parseCarriersConfig(
      params.SHIPPING_CARRIERS_CONFIG,
      logger,
    );

    const allCarrierCodes = carriersConfig.map((c) => c.code);
    const allServiceLevels = [
      ...new Set(carriersConfig.flatMap((c) => c.service_levels ?? [])),
    ];

    const estimates = await fetchEstimates({
      origin,
      destination,
      shipDate: todayUtc(),
      carriers: allCarrierCodes,
      serviceLevels: allServiceLevels,
      apiKey: params.SHIPPING_ESTIMATES_API_KEY,
      logger,
    });

    if (!estimates) {
      logger.warn(
        "Shipping Estimates API unavailable — returning methods without estimates",
      );
    }

    const operations = [];

    for (const carrierConfig of carriersConfig) {
      const { code: carrierCode, service_levels: serviceLevels = [] } =
        carrierConfig;

      for (const serviceLevel of serviceLevels) {
        const additionalData = buildEstimateAdditionalData(
          estimates,
          carrierCode,
          serviceLevel,
        );

        operations.push({
          op: "add",
          path: "result",
          value: {
            carrier_code: carrierCode,
            method: `${carrierCode.toLowerCase()}_${serviceLevel}`,
            method_title: `${carrierCode} ${serviceLevel.charAt(0).toUpperCase() + serviceLevel.slice(1)}`,
            price: 0,
            cost: 0,
            additional_data: additionalData,
          },
        });
      }
    }

    logger.info(`Returning ${operations.length} shipping method operations`);

    checkoutMetrics.shippingMethodsCounter.add(1, { status: "success" });

    return {
      statusCode: HTTP_OK,
      body: JSON.stringify(operations),
    };
  } catch (err) {
    logger.error(`Error in shipping methods: ${err.message}`);
    checkoutMetrics.shippingMethodsCounter.add(1, {
      status: "error",
      error_code: "exception",
    });
    return webhookErrorResponse(`Server error: ${err.message}`);
  }
}

export const main = instrumentEntrypoint(shippingMethods, {
  ...telemetryConfig,
  isSuccessful: isWebhookSuccessful,
});
