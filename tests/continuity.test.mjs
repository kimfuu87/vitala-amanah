import test from "node:test";
import assert from "node:assert/strict";
import { readableSections, starterProgress, writePackLines } from "../lib/continuity/pack.ts";
import { malaysiaDate, upcomingReviews } from "../lib/continuity/reviews.ts";
import { safeReturnPath } from "../lib/continuity/navigation.ts";
import { billingOffers, getCheckoutPrice, resolvePlanFromPrice } from "../lib/billing/plans.ts";

test("legacy Family Pack instructions are exported and explicit clearing wins", () => {
  const sections = readableSections({
    personal_instructions: " Call the family. ", immediate_action_checklist: "Make arrangements",
    documents: "Blue folder", protection: "Private policy", unexpected: "Skip me",
  });
  assert.equal(starterProgress(sections), 67);
  assert.deepEqual(writePackLines(sections, ["instructions", "actions"]), [
    { heading: "First things to do", value: "Make arrangements" },
    { heading: "Additional instructions", value: "Call the family." },
  ]);
  assert.equal(readableSections({ instructions: "", personal_instructions: "Removed" }).instructions, undefined);
  assert.equal(sections.unexpected, undefined);
});

test("review digest uses Malaysian dates and skips inactive policies", () => {
  assert.equal(malaysiaDate(new Date("2026-12-01T18:00:00Z")), "2026-12-02");
  const reviews = upcomingReviews({
    today: "2026-12-02",
    policies: [
      { id: "p", provider: "Example", status: "Active", renewal_date: "2026-12-30" },
      { id: "c", provider: "Cancelled", status: "Cancelled", renewal_date: "2026-12-20" },
    ],
    legacy: [{ id: "n", title: "KWSP", record_type: "Nomination", review_date: null }],
    pack: { last_reviewed_at: "2026-01-01T04:00:00Z" },
  });
  assert.deepEqual(reviews.map(row => row.key), ["n", "p", "family-pack"]);
});

test("auth return is limited to existing app destinations", () => {
  assert.equal(safeReturnPath("/shared"), "/shared");
  assert.equal(safeReturnPath("//another-origin.example"), "/onboarding");
});

test("founding price keeps existing Stripe subscription prices resolvable", () => {
  process.env.STRIPE_PRO_FOUNDING_PRICE_ID = "price_founder_test";
  process.env.STRIPE_PRO_ANNUAL_PRICE_ID = "price_standard_test";
  try {
    assert.deepEqual(getCheckoutPrice("pro","annual"), { amountSen: 14900, priceId: "price_founder_test", founding: true });
    assert.deepEqual(resolvePlanFromPrice("price_standard_test"), { plan: "pro", cycle: "annual" });
    assert.deepEqual(resolvePlanFromPrice("price_founder_test"), { plan: "pro", cycle: "annual" });
    assert.equal(billingOffers().family.annual.enabled, false);
  } finally {
    delete process.env.STRIPE_PRO_FOUNDING_PRICE_ID;
    delete process.env.STRIPE_PRO_ANNUAL_PRICE_ID;
  }
});
