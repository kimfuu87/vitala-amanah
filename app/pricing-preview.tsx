"use client";

import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { billingOffers } from "@/lib/billing/plans";

type Offers = ReturnType<typeof billingOffers>;
const plans = [
  { id: "free", label: "Free", description: "Start organising the essentials.", items: ["10 asset and liability records", "Printable Family Pack", "Two trusted contact entries", "Links to official services"] },
  { id: "pro", label: "Pro", description: "More room to organise and review.", items: ["Full individual organiser", "One managed family profile", "Calendar reminders and professional review PDF"] },
  { id: "family", label: "Family", description: "Prepare and share a plan together.", items: ["Verified, revocable sharing", "Up to five managed dependants", "Shared checklists and handover test"] },
] as const;

export function PricingPreview({ offers, canSignIn }: { offers: Offers; canSignIn: boolean }) {
  const [cycle, setCycle] = useState<"annual" | "monthly">("annual");

  return <section id="pricing" className="marketing-section site-pricing" aria-labelledby="pricing-title">
    <div className="marketing-heading">
      <div><h2 id="pricing-title">Choose your plan</h2><p>Start with the essentials. Upgrade when you need more.</p></div>
      <div className="price-cycle" aria-label="Billing period" role="group">
        <button type="button" aria-pressed={cycle === "annual"} onClick={() => setCycle("annual")}>Yearly</button>
        <button type="button" aria-pressed={cycle === "monthly"} onClick={() => setCycle("monthly")}>Monthly</button>
      </div>
    </div>
    <div className="site-price-grid">{plans.map(plan => {
      const quote = plan.id === "free" ? null : offers[plan.id][cycle];
      return <article key={plan.id} className="site-price-card" data-featured={plan.id === "family"}>
        <h3>{plan.label}</h3><p>{plan.description}</p>
        <div className="site-price"><strong>RM {quote ? (quote.amountSen / 100).toFixed(cycle === "monthly" ? 2 : 0) : 0}</strong>
          {quote && <span>/{cycle === "annual" ? "year" : "month"}</span>}</div>
        <small>{quote?.founding ? "Founding annual price" : quote && !quote.enabled ? "Online checkout pending" : ""}</small>
        <ul>{plan.items.map(item => <li key={item}><Check size={17} aria-hidden="true" />{item}</li>)}</ul>
        {canSignIn && <Link className={plan.id === "family" ? "public-primary" : "public-secondary"} href="/login?mode=signup">
          {plan.id === "free" ? "Get started" : `Explore ${plan.label}`}<ArrowRight size={16} aria-hidden="true" />
        </Link>}
      </article>;
    })}</div>
    <p className="site-pricing-note">Optional assisted setup is RM149 per session.</p>
  </section>;
}
