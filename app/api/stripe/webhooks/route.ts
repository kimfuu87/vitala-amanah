import { resolvePlanFromPrice } from "@/lib/billing/plans";
import { constructWebhookEvent } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";
import type Stripe from "stripe";

export async function POST(request: Request) {
  const payload = await request.text();
  const signature = request.headers.get("stripe-signature");
  if (!signature || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });
  }

  let event: Stripe.Event;
  try {
    event = constructWebhookEvent(payload, signature);
  } catch (error) {
    console.error("[stripe/webhooks] signature verification failed", error);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const supabase = createAdminClient();
  try {
    const { error: eventError } = await supabase.from("payment_webhook_events").insert({
      id: event.id,
      provider: "stripe",
      event_type: event.type,
    });
    if (eventError?.code === "23505") return NextResponse.json({ received: true, duplicate: true });
    if (eventError) throw eventError;

    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.metadata?.userId;
        if (!userId) throw new Error("Checkout session is missing user metadata");
        if (session.customer) {
          const { error } = await supabase.from("profiles").update({ stripe_customer_id: String(session.customer) }).eq("id", userId);
          if (error) throw error;
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated": {
        const subscription = event.data.object as Stripe.Subscription;
        const userId = subscription.metadata?.userId;
        const priceId = subscription.items.data[0]?.price.id;
        const selection = priceId ? resolvePlanFromPrice(priceId) : null;
        if (!userId || !selection) throw new Error(`Subscription metadata or price is invalid: ${priceId ?? "missing"}`);
        const periodEnd = new Date(subscription.current_period_end * 1000);
        const entitled = subscription.status === "active" || subscription.status === "trialing";
        const { error: subscriptionError } = await supabase.from("subscriptions").upsert({
          id: subscription.id,
          owner_id: userId,
          stripe_customer_id: String(subscription.customer),
          status: subscription.status,
          plan: selection.plan,
          billing_cycle: selection.cycle,
          price_id: priceId,
          current_period_end: periodEnd.toISOString(),
          cancel_at_period_end: subscription.cancel_at_period_end,
          updated_at: new Date().toISOString(),
        });
        if (subscriptionError) throw subscriptionError;
        const { error: profileError } = await supabase.from("profiles").update({
          plan: entitled ? selection.plan : "free",
          billing_cycle: selection.cycle,
          renewal_date: periodEnd.toISOString().slice(0, 10),
          ...(entitled ? { grace_period_ends_at: null } : {}),
        }).eq("id", userId);
        if (profileError) throw profileError;
        break;
      }
      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        const graceEnd = new Date(Date.now() + 30 * 86_400_000).toISOString();
        const { error } = await supabase.from("subscriptions").update({ status: "canceled", grace_period_ends_at: graceEnd, updated_at: new Date().toISOString() }).eq("id", subscription.id);
        if (error) throw error;
        await supabase.from("profiles").update({ grace_period_ends_at: graceEnd }).eq("stripe_customer_id", String(subscription.customer));
        break;
      }
      case "invoice.payment_failed":
      case "invoice.payment_succeeded": {
        const invoice = event.data.object as Stripe.Invoice;
        const { data: profile, error: profileLookupError } = await supabase.from("profiles").select("id").eq("stripe_customer_id", String(invoice.customer)).maybeSingle();
        if (profileLookupError) throw profileLookupError;
        if (!profile?.id) break;
        const paid = event.type === "invoice.payment_succeeded";
        const { error } = await supabase.from("payment_records").upsert({
          owner_id: profile.id,
          provider: "stripe",
          external_reference: invoice.id,
          amount_sen: paid ? invoice.amount_paid : invoice.amount_due,
          currency: invoice.currency.toUpperCase(),
          status: paid ? "paid" : "failed",
          receipt_url: invoice.hosted_invoice_url,
          paid_at: paid ? new Date().toISOString() : null,
        }, { onConflict: "provider,external_reference" });
        if (error) throw error;
        await supabase.from("profiles").update({ grace_period_ends_at: paid ? null : new Date(Date.now() + 30 * 86_400_000).toISOString() }).eq("id", profile.id);
        break;
      }
    }
  } catch (error) {
    console.error(`[stripe/webhooks] failed to process ${event.type}`, error);
    await supabase.from("payment_webhook_events").delete().eq("id", event.id);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
