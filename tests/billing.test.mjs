import test from "node:test";
import assert from "node:assert/strict";
import { isBillingCycle, isPaidPlan, resolvePlanFromPrice } from "../lib/billing/plans.ts";

test("checkout accepts only supported plan and cycle names", () => {
  assert.equal(isPaidPlan("pro"), true);
  assert.equal(isPaidPlan("family"), true);
  assert.equal(isPaidPlan("free"), false);
  assert.equal(isBillingCycle("annual"), true);
  assert.equal(isBillingCycle("lifetime"), false);
});

test("Stripe price mapping is allowlisted on the server", () => {
  process.env.STRIPE_FAMILY_ANNUAL_PRICE_ID = "price_family_annual_test";
  assert.deepEqual(resolvePlanFromPrice("price_family_annual_test"), { plan: "family", cycle: "annual" });
  assert.equal(resolvePlanFromPrice("price_supplied_by_browser"), null);
});
