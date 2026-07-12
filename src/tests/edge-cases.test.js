import { describe, it, expect } from "vitest";
import { mapStripeStatusToCanonical } from "../../utils.js";
import { CANNONICAL_STATUS } from "../../constants.js";

describe("Edge Case: Unmapped Status Detection", () => {
  it("should default unmapped statuses to PENDING (not collected)", () => {
    // Simulate Stripe adding a new status we haven't mapped yet
    const newUnknownStatus = "on_hold";
    const result = mapStripeStatusToCanonical(newUnknownStatus);

    // Should NOT count as collected revenue
    expect(result).toBe(CANNONICAL_STATUS.PENDING);
    expect(result).not.toBe(CANNONICAL_STATUS.COLLECTED);
  });

  it("should map all known Stripe statuses correctly", () => {
    const mappings = [
      { stripe: "succeeded", expected: CANNONICAL_STATUS.COLLECTED },
      { stripe: "pending", expected: CANNONICAL_STATUS.PENDING },
      { stripe: "processing", expected: CANNONICAL_STATUS.PENDING },
      { stripe: "requires_action", expected: CANNONICAL_STATUS.PENDING },
      { stripe: "canceled", expected: CANNONICAL_STATUS.UNCOLLECTED },
      { stripe: "failed", expected: CANNONICAL_STATUS.UNCOLLECTED },
    ];

    mappings.forEach(({ stripe, expected }) => {
      expect(mapStripeStatusToCanonical(stripe)).toBe(expected);
    });
  });

  it("should only count 'collected' as revenue", async () => {
    const { COLLECTED_STATUSES } = await import("../../utils.js");

    expect(COLLECTED_STATUSES).toEqual(["collected"]);
    expect(COLLECTED_STATUSES).not.toContain("pending");
    expect(COLLECTED_STATUSES).not.toContain("uncollected");
  });
});
