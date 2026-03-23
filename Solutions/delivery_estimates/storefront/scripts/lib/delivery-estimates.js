import { fetchGraphQl } from '@dropins/storefront-cart/api.js';

const BFF_ENDPOINT = 'https://3117813-237olivetoad.adobeioruntime.net/api/v1/web/commerce-checkout-starter-kit/get-delivery-estimates';
const CACHE_KEY = 'delivery_estimate_default';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Fetches the best delivery estimate from the BFF endpoint.
 * Results are cached in sessionStorage for 5 minutes.
 * Returns null on any error — never throws.
 *
 * @returns {Promise<{best_estimation: {carrier_code: string, delivery_date: string, transit_days: number}|null}|null>}
 */
export async function fetchDeliveryEstimate() {
  try {
    const cached = sessionStorage.getItem(CACHE_KEY);
    if (cached) {
      const { data, expiresAt } = JSON.parse(cached);
      if (Date.now() < expiresAt) return data;
    }
  } catch (_) {
    // ignore corrupt cache
  }

  try {
    const response = await fetch(BFF_ENDPOINT);
    if (!response.ok) return null;

    const data = await response.json();

    try {
      sessionStorage.setItem(
        CACHE_KEY,
        JSON.stringify({ data, expiresAt: Date.now() + CACHE_TTL_MS }),
      );
    } catch (_) {
      // ignore storage quota errors
    }

    return data;
  } catch (_) {
    return null;
  }
}

const SHIPPING_ESTIMATES_QUERY = `
  query GetShippingMethodEstimates($cartId: String!) {
    cart(cart_id: $cartId) {
      shipping_addresses {
        available_shipping_methods {
          carrier_code
          method_code
          additional_data {
            key
            value
          }
        }
      }
    }
  }
`;

/**
 * Fetches available shipping methods with additional_data for a given cart.
 * Returns a Map keyed by "carrier_code - method_code" (matching the drop-in's
 * ShippingMethod.value format) with delivery estimate fields as values.
 * Returns an empty Map on any error — never throws.
 *
 * @param {string} cartId
 * @returns {Promise<Map<string, {deliveryDate: string|null, safeDeliveryDate: string|null, transitDays: number|null, cutoffDatetimeUtc: string|null}>>}
 */
export async function fetchShippingMethodEstimates(cartId) {
  const empty = new Map();
  if (!cartId) return empty;

  try {
    const { data, errors } = await fetchGraphQl(SHIPPING_ESTIMATES_QUERY, {
      variables: { cartId },
    });

    if (errors || !data?.cart?.shipping_addresses?.[0]?.available_shipping_methods) {
      return empty;
    }

    const methods = data.cart.shipping_addresses[0].available_shipping_methods;
    const map = new Map();

    methods.forEach((method) => {
      const key = `${method.carrier_code} - ${method.method_code}`;
      map.set(key, getDeliveryEstimate(method.additional_data));
    });

    return map;
  } catch (_) {
    return empty;
  }
}

/**
 * Extracts delivery estimate fields from an additional_data key-value array.
 *
 * @param {Array<{key: string, value: string}>} additionalData
 * @returns {{deliveryDate: string|null, safeDeliveryDate: string|null, transitDays: number|null, cutoffDatetimeUtc: string|null}}
 */
export function getDeliveryEstimate(additionalData = []) {
  const get = (key) => additionalData?.find((d) => d.key === key)?.value ?? null;
  const transitRaw = get('estimated_transit_days');
  return {
    deliveryDate: get('estimated_delivery_date'),
    safeDeliveryDate: get('safe_delivery_date'),
    transitDays: transitRaw !== null ? parseInt(transitRaw, 10) : null,
    cutoffDatetimeUtc: get('cutoff_datetime_utc'),
  };
}

/**
 * Formats a YYYY-MM-DD date string as a short human-readable date.
 * Parses in local time to avoid UTC offset surprises.
 *
 * @param {string} dateStr - e.g. "2026-03-24"
 * @returns {string} - e.g. "Tue, Mar 24"
 */
export function formatDate(dateStr) {
  if (!dateStr) return '';
  const date = new Date(`${dateStr}T00:00:00`);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Formats a UTC ISO 8601 cutoff datetime as a countdown string.
 * Returns null if the cutoff has passed or the input is absent.
 *
 * @param {string|null} cutoffUtcStr - e.g. "2026-03-22T13:00:00.000Z"
 * @returns {string|null} - e.g. "Order within 2h 15m" or null
 */
export function formatCountdown(cutoffUtcStr) {
  if (!cutoffUtcStr) return null;

  const cutoff = new Date(cutoffUtcStr);
  const diffMs = cutoff.getTime() - Date.now();
  if (diffMs <= 0) return null;

  const totalMinutes = Math.floor(diffMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  const parts = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (parts.length === 0) return null;

  return `Order within ${parts.join(' ')}`;
}
