import assert from "node:assert/strict";
import test from "node:test";
import { debtPayoff, debtServiceRatio, loanEligibility, loanPayment, savingsGrowth } from "../lib/finance/calculators.ts";
import { annualReviewStatus, nextAnnualReview } from "../lib/continuity/reviews.ts";

test("DSR compares monthly debts with take-home income", () => {
  assert.equal(debtServiceRatio(5000, 1500), 30);
  assert.equal(debtServiceRatio(5000, 1500 + 400), 38);
});

test("loan eligibility honours the DSR cap and zero-rate loans", () => {
  assert.deepEqual(loanEligibility(5000, 2100, 40, 4.2, 360), { available: 0, principal: 0 });
  assert.deepEqual(loanEligibility(5000, 1500, 40, 0, 120), { available: 500, principal: 60000 });
  assert.equal(loanPayment(60000, 0, 120), 500);
  const estimate = loanEligibility(5000, 1500, 40, 4.2, 300);
  assert.ok(Math.abs(loanPayment(estimate.principal, 4.2, 300) - estimate.available) < 0.001);
});

test("debt payoff recognises when a payment cannot reduce the balance", () => {
  assert.equal(debtPayoff(10000, 12, 100), null);
  assert.deepEqual(debtPayoff(0, 12, 100), { months: 0, interest: 0 });
  assert.deepEqual(debtPayoff(1000, 0, 300), { months: 4, interest: 0 });
  const result = debtPayoff(1000, 12, 600);
  assert.equal(result.months, 2);
  assert.ok(Math.abs(result.interest - 14.10) < 0.001);
});

test("savings contributions work with zero interest and start growing the following month", () => {
  assert.equal(savingsGrowth(1000, 100, 0, 12), 2200);
  assert.equal(savingsGrowth(1000, 100, 12, 1), 1110);
});

test("annual review dates use Malaysia time and handle leap years and scheduled dates", () => {
  assert.equal(nextAnnualReview("2024-02-29T15:00:00Z"), "2025-02-28");
  assert.equal(nextAnnualReview("2026-12-05T20:00:00Z"), "2027-12-06");
  assert.equal(annualReviewStatus(undefined, "2026-12-05"), "Never confirmed");
  assert.equal(annualReviewStatus("2025-12-05", "2026-12-05"), "Review due");
  assert.equal(annualReviewStatus("2026-06-01", "2026-12-05", "2026-12-01"), "Review due");
  assert.equal(annualReviewStatus("2026-06-01", "2026-12-05"), "Current");
});
