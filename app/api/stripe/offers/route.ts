import { billingOffers } from "@/lib/billing/plans";

export function GET() {
  return Response.json(billingOffers(), { headers: { "Cache-Control": "no-store" } });
}
