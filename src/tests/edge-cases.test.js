import { describe, it, expect } from "vitest";
import { mapStripeStatusToCanonical } from "../utils.js";
import { CANONICAL_STATUS } from "../constants.js";

describe("Edge Case: Unmapped Status Detection", () => {
  it("should default unmapped statuses to PENDING (not collected)", () => {
    // Simulate Stripe adding a new status we haven't mapped yet
    const newUnknownStatus = "on_hold";
    const result = mapStripeStatusToCanonical(newUnknownStatus);

    // Should NOT count as collected revenue
    expect(result).toBe(CANONICAL_STATUS.PENDING);
    expect(result).not.toBe(CANONICAL_STATUS.COLLECTED);
  });

  it("should map all known Stripe statuses correctly", () => {
    const mappings = [
      { stripe: "succeeded", expected: CANONICAL_STATUS.COLLECTED },
      { stripe: "pending", expected: CANONICAL_STATUS.PENDING },
      { stripe: "processing", expected: CANONICAL_STATUS.PENDING },
      { stripe: "requires_action", expected: CANONICAL_STATUS.PENDING },
      { stripe: "canceled", expected: CANONICAL_STATUS.UNCOLLECTED },
      { stripe: "failed", expected: CANONICAL_STATUS.UNCOLLECTED },
    ];

    mappings.forEach(({ stripe, expected }) => {
      expect(mapStripeStatusToCanonical(stripe)).toBe(expected);
    });
  });

  it("should only count 'collected' as revenue", async () => {
    const { COLLECTED_STATUSES } = await import("../utils.js");

    expect(COLLECTED_STATUSES).toEqual(["collected"]);
    expect(COLLECTED_STATUSES).not.toContain("pending");
    expect(COLLECTED_STATUSES).not.toContain("uncollected");
  });
});
