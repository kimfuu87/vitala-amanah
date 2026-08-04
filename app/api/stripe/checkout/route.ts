import { createClient } from "@/lib/supabase/server";
import { createCheckoutSession } from "@/lib/stripe";
import { NextResponse } from "next/server";
import { getStripePrice, isBillingCycle, isPaidPlan } from "@/lib/billing/plans";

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

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as { plan?: unknown; cycle?: unknown };
    if (!isPaidPlan(body.plan) || !isBillingCycle(body.cycle)) {
      return NextResponse.json({ error: "Choose a valid plan and billing period." }, { status: 400 });
    }
    if (!process.env.STRIPE_SECRET_KEY) {
      return NextResponse.json({ error: "Stripe credentials are not configured." }, { status: 503 });
    }
    const { priceId } = getStripePrice(body.plan, body.cycle);
    if (!priceId) {
      return NextResponse.json({ error: `${body.plan} ${body.cycle} checkout is not configured.` }, { status: 503 });
    }

    const origin = process.env.NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin;

    // Look up existing Stripe customer ID if stored
    const { data: profile } = await supabase
      .from("profiles")
      .select("stripe_customer_id")
      .eq("id", user.id)
      .single();

    const session = await createCheckoutSession({
      priceId,
      customerId: profile?.stripe_customer_id ?? undefined,
      userId: user.id,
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
