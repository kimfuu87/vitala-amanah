"use client";

import { useEffect, useState } from "react";
import type { BillingProfile, Payment } from "./account-controls";
import type { billingOffers } from "@/lib/billing/plans";

type Offers = ReturnType<typeof billingOffers>;

const rows = [
  ["Private organiser", "1 account", "1 account", "Separate login for each recipient"],
  ["Managed family profiles", "—", "1", "Up to 5 dependants"],
  ["Structured records", "10", "Fair use", "Fair use across household"],
  ["Policies", "3", "Fair use", "Fair use across household"],
  ["Trusted contacts", "2", "10", "25 across household"],
  ["Document metadata", "5", "Fair use", "Shared household register"],
  ["Family Pack", "Printable PDF", "Printable PDF", "Profiles and verified sharing"],
  ["Reports", "Basic", "All individual", "Individual + household"],
  ["Retirement", "Core projection", "All scenarios", "Member scenarios"],
  ["Shared checklists", "—", "—", "Assign tasks and test a handover"],
] as const;

export function BillingPanel({ profile, payments, trialEnd, lifetimePlan = null }: { profile: BillingProfile | null; payments: Payment[]; trialEnd?: string | null; lifetimePlan?: "pro" | "family" | null }) {
  const [cycle, setCycle] = useState<"monthly" | "annual">("annual");
  const [compare, setCompare] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [offers, setOffers] = useState<Offers | null>(null);
  useEffect(() => {
    let active = true;
    fetch("/api/stripe/offers").then(response => response.ok ? response.json() : null)
      .then(data => { if (active) setOffers(data); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const price = (plan: "pro" | "family") => {
    const offer = offers?.[plan][cycle];
    return offer ? `RM${(offer.amountSen/100).toFixed(cycle==="monthly"?2:0)}/${cycle==="annual"?"year":"month"}` : "See plan details";
  };

  async function billing(path: string, body?: object) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const data = await response.json();
      if (data.url) location.href = data.url;
      else setMessage(data.message || data.error || "Billing is unavailable.");
    } catch {
      setMessage("Billing could not be reached. Your work is preserved; please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className="title-row"><div><span className="eyebrow">BILLING</span><h1>Your plan and usage</h1><p>Choose a plan, manage renewal and download provider receipts.</p></div></div>
    <section className="panel billing-current"><div><span className="pill">{profile?.plan || "free"}</span><h2>Current plan</h2><p>{lifetimePlan ? `Lifetime ${lifetimePlan === "family" ? "Family (includes Pro)" : "Pro"} for the owner. RM0 with no renewal date.` : trialEnd && trialEnd === profile?.renewal_date ? `Complimentary access through ${trialEnd}` : `Renewal ${profile?.renewal_date || "not scheduled"}`}</p>{profile?.stripe_customer_id && <button className="secondary" disabled={busy} onClick={() => billing("/api/stripe/portal")}>Manage subscription</button>}</div><div className="usage-grid"><div><small>Records</small><b>{profile?.record_count || 0}</b></div><div><small>Grace period</small><b>{profile?.grace_period_ends_at ? `Until ${profile.grace_period_ends_at.slice(0, 10)}` : "Not active"}</b></div></div></section>
    <div className="billing-cycle" role="group" aria-label="Billing period"><button className={cycle === "monthly" ? "active" : ""} onClick={() => setCycle("monthly")}>Monthly</button><button className={cycle === "annual" ? "active" : ""} onClick={() => setCycle("annual")}>Annual</button></div>
    <div className="pricing-grid">
      <Plan name="Free" price="RM0" copy="Starter organiser and printable Family Pack" compare={() => setCompare(true)} />
      <Plan name="Pro" price={lifetimePlan ? "Included for life" : price("pro")} note={!lifetimePlan && offers?.pro[cycle].founding ? "Founding annual offer" : undefined} copy="Full individual planning and professional review reports" busy={busy} action={!lifetimePlan && offers?.pro[cycle].enabled ? () => billing("/api/stripe/checkout", { plan: "pro", cycle }) : undefined} compare={() => setCompare(true)} />
      <Plan name="Family" price={lifetimePlan === "family" ? "Included for life" : price("family")} note={lifetimePlan !== "family" && offers?.family[cycle].founding ? "Founding annual offer" : undefined} copy="Verified sharing, dependants, shared tasks and a handover test" busy={busy} action={lifetimePlan !== "family" && offers?.family[cycle].enabled ? () => billing("/api/stripe/checkout", { plan: "family", cycle }) : undefined} compare={() => setCompare(true)} />
    </div>
    {offers && (!offers.pro[cycle].enabled || !offers.family[cycle].enabled) && <p>Checkout for some plans is currently unavailable.</p>}
    <section className="panel continuity-panel"><h2>Assisted setup · RM149</h2><p>Request a guided session to organise your records and prepare the first Family Pack. The team will contact you to arrange the session and payment.</p>
      <div><button className="secondary" disabled={busy} onClick={() => billing("/api/assisted-setup")}>Request assisted setup</button></div></section>
    {compare && <section className="panel plan-comparison"><div className="panel-head"><div><h2>Compare plans</h2><p>Clear limits and prices, without fake urgency.</p></div><button className="close" onClick={() => setCompare(false)}>×</button></div><div className="comparison-grid"><b>Feature</b><b>Free</b><b>Pro</b><b>Family</b>{rows.flatMap(row => row.map((cell, index) => <span key={`${row[0]}-${index}`}>{cell}</span>))}</div></section>}
    <section className="panel"><div className="panel-head"><h2>Payment history & receipts</h2></div>{payments.length ? payments.map(payment => <article className="operation-card" key={payment.id}><div><b>{payment.provider} · RM {(payment.amount_sen / 100).toFixed(2)}</b><p>{payment.status} · {(payment.paid_at || payment.created_at).slice(0, 10)}</p></div>{payment.receipt_url && <a className="link" href={payment.receipt_url} target="_blank" rel="noreferrer">Receipt</a>}</article>) : <p>No payments yet.</p>}</section>
    {message && <div className="toast" role="status">{message}</div>}<p className="disclaimer">Access changes only after a signed provider webhook is recorded. A checkout return page never grants paid access.</p>
  </>;
}

function Plan({ name, price, note, copy, action, compare, busy }: { name: string; price: string; note?: string; copy: string; action?: () => void; compare: () => void; busy?: boolean }) {
  return <section className="panel plan-card"><span className="eyebrow">{name}</span><h2>{price}</h2>{note && <small>{note}</small>}<p>{copy}</p>{action && <button className="primary" disabled={busy} onClick={action}>{busy ? "Opening…" : "Upgrade now"}</button>}<button className="secondary" onClick={compare}>Compare plans</button></section>;
}
