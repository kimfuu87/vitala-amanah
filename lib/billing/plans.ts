export const BILLING_PLANS = {
  pro: {
    name: "Pro",
    monthly: { amountSen: 1990, env: "STRIPE_PRO_MONTHLY_PRICE_ID" },
    annual: { amountSen: 19900, env: "STRIPE_PRO_ANNUAL_PRICE_ID" },
  },
  family: {
    name: "Family",
    monthly: { amountSen: 3990, env: "STRIPE_FAMILY_MONTHLY_PRICE_ID" },
    annual: { amountSen: 39900, env: "STRIPE_FAMILY_ANNUAL_PRICE_ID" },
  },
} as const;

export type PaidPlan = keyof typeof BILLING_PLANS;
export type BillingCycle = "monthly" | "annual";

export function isPaidPlan(value: unknown): value is PaidPlan {
  return value === "pro" || value === "family";
}

export function isBillingCycle(value: unknown): value is BillingCycle {
  return value === "monthly" || value === "annual";
}

export function getStripePrice(plan: PaidPlan, cycle: BillingCycle) {
  const config = BILLING_PLANS[plan][cycle];
  return {
    ...config,
    priceId: process.env[config.env],
  };
}

export function resolvePlanFromPrice(priceId: string) {
  for (const plan of ["pro", "family"] as const) {
    for (const cycle of ["monthly", "annual"] as const) {
      if (getStripePrice(plan, cycle).priceId === priceId) return { plan, cycle };
    }
  }
  return null;
}
