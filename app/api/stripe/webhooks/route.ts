import { resolvePlanFromPrice } from "@/lib/billing/plans";
import { constructWebhookEvent, stripe, stripeAccountOptions } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import type Stripe from "stripe";

const subscriptionEvents = new Set(["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"]);

function stripeId(value: string | { id: string } | null) {
  return typeof value === "string" ? value : value?.id;
}

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  if (!process.env.STRIPE_WEBHOOK_SECRET) return Response.json({ error: "Webhook is unavailable." }, { status: 503 });
  if (!signature) return Response.json({ error: "Missing signature." }, { status: 400 });
  let event: Stripe.Event;
  try {
    event = constructWebhookEvent(await request.text(), signature);
  } catch {
    return Response.json({ error: "Invalid signature." }, { status: 400 });
  }

  try {
    let info: Record<string, unknown>;
    if (subscriptionEvents.has(event.type)) {
      const original = event.data.object as Stripe.Subscription;
      const current = event.type === "customer.subscription.deleted"
        ? original
        : await stripe.subscriptions.retrieve(original.id, stripeAccountOptions());
      const priceId = current.items.data[0]?.price.id;
      const plan = priceId && resolvePlanFromPrice(priceId);
      if (!plan || !current.metadata.userId) return Response.json({ received: true, ignored: true });
      info = {
        id: current.id, userId: current.metadata.userId, customer: stripeId(current.customer),
        status: event.type === "customer.subscription.deleted" ? "canceled" : current.status,
        periodEnd: new Date(current.current_period_end * 1000).toISOString(),
        priceId, plan: plan.plan, cycle: plan.cycle, cancelAtEnd: current.cancel_at_period_end,
      };
    } else if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      if (session.mode !== "subscription" || !session.metadata?.userId) return Response.json({ received: true, ignored: true });
      info = { userId: session.metadata.userId, customer: stripeId(session.customer) };
    } else if (event.type === "invoice.payment_failed" || event.type === "invoice.payment_succeeded") {
      const invoice = event.data.object;
      const id = stripeId(invoice.subscription);
      if (!id) return Response.json({ received: true, ignored: true });
      const subscription = await stripe.subscriptions.retrieve(id, stripeAccountOptions());
      if (!subscription.metadata.userId) return Response.json({ received: true, ignored: true });
      info = {
        id: invoice.id, userId: subscription.metadata.userId, customer: stripeId(invoice.customer),
        amount: event.type === "invoice.payment_succeeded" ? invoice.amount_paid : invoice.amount_due,
        currency: invoice.currency.toUpperCase(), receipt: invoice.hosted_invoice_url,
      };
    } else return Response.json({ received: true, ignored: true });

    const db = createAdminClient();
    const { data, error } = await db.rpc("apply_vitala_stripe_event", {
      event_id: event.id, event_kind: event.type, event_at: new Date(event.created * 1000).toISOString(), info,
    });
    if (error) throw error;
    return Response.json({ received: true, duplicate: data === false });
  } catch (error) {
    console.error("[stripe/webhooks]", event.type, error instanceof Error ? error.message : "database failure");
    return Response.json({ error: "Payment processing could not complete." }, { status: 500 });
  }
}
