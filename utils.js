import { CANNONICAL_STATUS } from "./constants.js";

export function mapStripeStatusToCanonical(stripeStatus) {
  switch (stripeStatus) {
    case "succeeded":
      return CANNONICAL_STATUS.COLLECTED;
    case "pending":
    case "processing":
    case "requires_action":
    case "requires_confirmation":
      return CANNONICAL_STATUS.PENDING;
    case "canceled":
    case "requires_payment_method":
    case "failed":
      return CANNONICAL_STATUS.UNCOLLECTED;
    default:
      // Log unmapped statuses so they don't silently become revenue
      console.warn(
        `⚠️  UNMAPPED STATUS DETECTED: "${stripeStatus}" - defaulting to PENDING (not counted as collected)`
      );
      return CANNONICAL_STATUS.PENDING;
  }
}

export const COLLECTED_STATUSES = ["collected"];

export function isCollected(canonicalStatus) {
  return COLLECTED_STATUSES.includes(canonicalStatus);
}
