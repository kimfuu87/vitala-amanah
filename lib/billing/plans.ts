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
    if (process.env[FOUNDING_PLANS[plan].env] === priceId) return { plan, cycle: "annual" as const };
    for (const cycle of ["monthly", "annual"] as const) {
      if (getStripePrice(plan, cycle).priceId === priceId) return { plan, cycle };
    }
  }
  return null;
}

export const FOUNDING_PLANS = {
  pro: { amountSen: 14900, env: "STRIPE_PRO_FOUNDING_PRICE_ID" },
  family: { amountSen: 24900, env: "STRIPE_FAMILY_FOUNDING_PRICE_ID" },
} as const;

export function getCheckoutPrice(plan: PaidPlan, cycle: BillingCycle) {
  const founding = FOUNDING_PLANS[plan];
  const priceId = process.env[founding.env];
  if (cycle === "annual" && priceId) return { amountSen: founding.amountSen, priceId, founding: true };
  return { ...getStripePrice(plan, cycle), founding: false };
}

export function billingOffers() {
  const ready = Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET && process.env.SUPABASE_SERVICE_ROLE_KEY);
  const quote = (plan: PaidPlan, cycle: BillingCycle) => {
    const { priceId, amountSen, founding } = getCheckoutPrice(plan,cycle);
    return { amountSen, founding, enabled: ready && Boolean(priceId) };
  };
  return {
    pro: { monthly: quote("pro","monthly"), annual: quote("pro","annual") },
    family: { monthly: quote("family","monthly"), annual: quote("family","annual") },
  };
}
