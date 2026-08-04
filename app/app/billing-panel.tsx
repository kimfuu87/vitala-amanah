"use client";

import { useState } from "react";
import type { BillingProfile, Payment } from "./account-controls";

const rows = [
  ["Price", "RM0", "RM19.90/mo · RM199/yr", "RM39.90/mo · RM399/yr"],
  ["Adult workspaces", "1", "1", "2"],
  ["Managed family profiles", "—", "1", "Up to 5 dependants"],
  ["Structured records", "10", "Fair use", "Fair use across household"],
  ["Policies", "3", "Fair use", "Fair use across household"],
  ["Trusted contacts", "2", "10", "25 across household"],
  ["Document metadata", "5", "Fair use", "Shared household register"],
  ["Storage", "100 MB", "2 GB", "5 GB shared"],
  ["Family Pack", "Preview", "Full PDF", "Member packs + sharing"],
  ["Reports", "Basic", "All individual", "Individual + household"],
  ["Retirement", "Core projection", "All scenarios", "Member scenarios"],
  ["Selected sharing", "Preview", "Trusted contacts", "Custom household grants"],
] as const;

export function BillingPanel({ profile, payments }: { profile: BillingProfile | null; payments: Payment[] }) {
  const [cycle, setCycle] = useState<"monthly" | "annual">("annual");
  const [compare, setCompare] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function billing(path: string, body?: object) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const data = await response.json();
      if (data.url) location.href = data.url;
      else setMessage(data.error || "Billing is unavailable.");
    } catch {
      setMessage("Billing could not be reached. Your work is preserved; please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className="title-row"><div><span className="eyebrow">BILLING</span><h1>Your plan and usage</h1><p>Choose a plan, manage renewal and download provider receipts.</p></div></div>
    <section className="panel billing-current"><div><span className="pill">{profile?.plan || "free"}</span><h2>Current plan</h2><p>{profile?.billing_cycle || "monthly"} billing · Renewal {profile?.renewal_date || "Not scheduled"}</p>{profile?.stripe_customer_id && <button className="secondary" disabled={busy} onClick={() => billing("/api/stripe/portal")}>Manage subscription</button>}</div><div className="usage-grid"><div><small>Records</small><b>{profile?.record_count || 0}</b></div><div><small>Storage</small><b>{((profile?.storage_used_bytes || 0) / 1024 / 1024).toFixed(1)} MB</b></div><div><small>Grace period</small><b>{profile?.grace_period_ends_at ? `Until ${profile.grace_period_ends_at.slice(0, 10)}` : "Not active"}</b></div></div></section>
    <div className="billing-cycle" role="group" aria-label="Billing period"><button className={cycle === "monthly" ? "active" : ""} onClick={() => setCycle("monthly")}>Monthly</button><button className={cycle === "annual" ? "active" : ""} onClick={() => setCycle("annual")}>Annual <small>Save 2 months</small></button></div>
    <div className="pricing-grid"><Plan name="Free" price="RM0" copy="Individual organiser with starter limits" compare={() => setCompare(true)} /><Plan name="Pro" price={cycle === "annual" ? "RM199/year" : "RM19.90/month"} note={cycle === "annual" ? "RM16.58/month equivalent" : "Billed monthly"} copy="Full individual planning and one managed profile" busy={busy} action={() => billing("/api/stripe/checkout", { plan: "pro", cycle })} compare={() => setCompare(true)} /><Plan name="Family" price={cycle === "annual" ? "RM399/year" : "RM39.90/month"} note={cycle === "annual" ? "RM33.25/month equivalent" : "Billed monthly"} copy="Two adults, dependants and household sharing" busy={busy} action={() => billing("/api/stripe/checkout", { plan: "family", cycle })} compare={() => setCompare(true)} /></div>
    {compare && <section className="panel plan-comparison"><div className="panel-head"><div><h2>Compare plans</h2><p>Clear limits and prices, without fake urgency.</p></div><button className="close" onClick={() => setCompare(false)}>×</button></div><div className="comparison-grid"><b>Feature</b><b>Free</b><b>Pro</b><b>Family</b>{rows.flatMap(row => row.map((cell, index) => <span key={`${row[0]}-${index}`}>{cell}</span>))}</div></section>}
    <section className="panel"><div className="panel-head"><h2>Payment history & receipts</h2><span className="pill amber">ToyyibPay awaits provider credentials</span></div>{payments.length ? payments.map(payment => <article className="operation-card" key={payment.id}><div><b>{payment.provider} · RM {(payment.amount_sen / 100).toFixed(2)}</b><p>{payment.status} · {(payment.paid_at || payment.created_at).slice(0, 10)}</p></div>{payment.receipt_url && <a className="link" href={payment.receipt_url} target="_blank" rel="noreferrer">Receipt</a>}</article>) : <p>No payments yet.</p>}</section>
    {message && <div className="toast" role="status">{message}</div>}<p className="disclaimer">Access changes only after a signed provider webhook is recorded. A checkout return page never grants paid access.</p>
  </>;
}

function Plan({ name, price, note, copy, action, compare, busy }: { name: string; price: string; note?: string; copy: string; action?: () => void; compare: () => void; busy?: boolean }) {
  return <section className="panel plan-card"><span className="eyebrow">{name}</span><h2>{price}</h2>{note && <small>{note}</small>}<p>{copy}</p>{action && <button className="primary" disabled={busy} onClick={action}>{busy ? "Opening…" : "Upgrade now"}</button>}<button className="secondary" onClick={compare}>Compare plans</button></section>;
}
