import { createClient } from "@/lib/d1/server";
import { lifetimeOwnerPlan } from "@/lib/d1/owner";
import { database } from "@/lib/d1/runtime";
import { createCheckoutSession, stripe, stripeAccountOptions } from "@/lib/stripe";
import { NextResponse } from "next/server";
import { billingOffers, getCheckoutPrice, isBillingCycle, isPaidPlan } from "@/lib/billing/plans";

/**
 * POST /api/stripe/checkout
 * Body: { plan: "pro" | "family", cycle: "monthly" | "annual" }
 *
 * Creates a Stripe Checkout Session for the authenticated user.
 * Respects Connect platform fee if STRIPE_PLATFORM_FEE_PERCENT is set.
 */
export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || !user.email_confirmed_at || user.email === "demo@vitala-amanah.app" || user.email === process.env.DEMO_ACCOUNT_EMAIL) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as { plan?: unknown; cycle?: unknown };
    if (!isPaidPlan(body.plan) || !isBillingCycle(body.cycle)) {
      return NextResponse.json({ error: "Choose a valid plan and billing period." }, { status: 400 });
    }
    const lifetime = await lifetimeOwnerPlan(await database(), user.id);
    if (lifetime === "family" || lifetime === body.plan) {
      return NextResponse.json({ error: "This plan is already included with your lifetime owner access." }, { status: 409 });
    }
    const { priceId, amountSen } = getCheckoutPrice(body.plan, body.cycle);
    if (!billingOffers()[body.plan][body.cycle].enabled || !priceId) {
      return NextResponse.json({ error: "Online checkout is not available yet." }, { status: 503 });
    }
    const origin = process.env.NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin;
    const [{ data: profile, error: profileError }, { data: existing, error: subscriptionError }, stripePrice] = await Promise.all([
      supabase.from("profiles").select("stripe_customer_id").eq("id", user.id).single(),
      supabase.from("subscriptions").select("id").eq("owner_id", user.id)
        .not("stripe_customer_id", "is", null).in("status", ["active", "trialing", "past_due", "incomplete", "unpaid", "paused"]).limit(1),
      stripe.prices.retrieve(priceId, stripeAccountOptions()),
    ]);
    if (profileError || subscriptionError) return NextResponse.json({ error: "Your current billing details could not be checked." }, { status: 503 });
    if (existing?.length) return NextResponse.json({ error: "Open Manage subscription to change your current plan." }, { status: 409 });
    const interval = body.cycle === "annual" ? "year" : "month";
    if (!stripePrice.active || stripePrice.currency !== "myr" || stripePrice.unit_amount !== amountSen ||
        stripePrice.recurring?.interval !== interval || stripePrice.recurring.interval_count !== 1) {
      return NextResponse.json({ error: "The checkout price needs verification before it can be charged." }, { status: 503 });
    }

    const session = await createCheckoutSession({
      priceId,
      customerId: profile?.stripe_customer_id ?? undefined,
      userId: user.id,
      email: user.email,
      successUrl: `${origin}/app?checkout=success`,
      cancelUrl: `${origin}/app?checkout=canceled`,
      plan: body.plan,
    });

    return NextResponse.json({ url: session.url });
  } catch (err) {
    console.error("[stripe/checkout]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
