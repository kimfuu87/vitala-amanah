"use client";

import { ArrowDownLeft, ArrowRight, ArrowUpRight, Calculator, Check, ChevronRight, Circle, CircleHelp, Clock3, FolderHeart, Landmark, Plus, ShieldCheck, Users, Wallet } from "lucide-react";
import type { View } from "./workspace-shell";

export type DashboardTask = {
  label: string; description: string; done: boolean; view: View; goal?: string;
};

const ringFormat = new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR", maximumFractionDigits: 0 });
const amounts = (value: number) => ringFormat.format(value);

export function WorkspaceDashboard({
  name, plan, totals, packProgress, score, reviewCount, tasks, goal, navigate, add, sample = false,
}: {
  name: string; plan?: string; totals: { assets: number; debts: number; coverage: number };
  packProgress: number; score: number; reviewCount: number; tasks: DashboardTask[]; goal?: string;
  navigate: (view: View) => void; add?: (type: "asset" | "policy" | "contact") => void; sample?: boolean;
}) {
  const outstanding = tasks.filter(task => !task.done);
  const next = outstanding.find(task => task.goal === goal) ?? outstanding[0];
  const assetsAndDebts = totals.assets + totals.debts;
  const assetRatio = assetsAndDebts > 0 ? Math.min(100, Math.max(0, totals.assets / assetsAndDebts * 100)) : 0;

  return <div className="workspace-overview">
    <div className="overview-greeting">
      <div>{sample && <span className="workspace-plan">Sample workspace</span>}
        <h1>{name ? `Welcome, ${name.trim().split(/\s+/)[0]}` : "Your overview"}</h1>
        <p>See what you’ve organised and what your family still needs.</p></div>
      {add && <button type="button" className="primary" onClick={() => add("asset")}><Plus size={18} aria-hidden="true" /> Add asset</button>}
    </div>

    <div className="overview-lead">
      <section className="overview-next" aria-labelledby="overview-next-title">
        <span className="overview-next-label">{next ? "Next step" : "Family continuity"}</span>
        <div className="overview-next-main">
          <div><h2 id="overview-next-title">{next?.label ?? "Review your Family Pack"}</h2>
            <p>{next?.description ?? "Check that your contacts and instructions are still current."}</p></div>
          <button type="button" className="primary" onClick={() => navigate(next?.view ?? "familyPack")}>
            {next ? "Get started" : "Open Family Pack"} <ArrowRight size={18} aria-hidden="true" /></button>
        </div>
      </section>
      <button type="button" className="overview-pack" onClick={() => navigate("familyPack")}>
        <span className="overview-icon"><FolderHeart size={21} aria-hidden="true" /></span>
        <span className="overview-pack-title"><b>Family Pack</b><ArrowUpRight size={17} aria-hidden="true" /></span>
        <span className="overview-pack-number">{packProgress}% <small>complete</small></span>
        <progress value={packProgress} max={100} aria-label="Family Pack completion" />
      </button>
    </div>

    <div className="overview-metrics">
      <button className="overview-metric" type="button" onClick={() => navigate("wealth")}><span className="overview-icon"><Wallet size={19} aria-hidden="true" /></span>
        <span><small>Estimated net worth</small><b>{amounts(totals.assets - totals.debts)}</b></span><ChevronRight size={16} aria-hidden="true" /></button>
      <button className="overview-metric" type="button" onClick={() => navigate("protection")}><span className="overview-icon"><ShieldCheck size={19} aria-hidden="true" /></span>
        <span><small>Recorded cover</small><b>{amounts(totals.coverage)}</b></span><ChevronRight size={16} aria-hidden="true" /></button>
      <button className="overview-metric" type="button" onClick={() => navigate("reminders")}><span className="overview-icon"><Clock3 size={19} aria-hidden="true" /></span>
        <span><small>Upcoming or overdue reviews</small><b>{reviewCount}</b></span><ChevronRight size={16} aria-hidden="true" /></button>
    </div>

    <div className="overview-details">
      <section className="panel overview-review" aria-labelledby="readiness-title">
        <div className="overview-section-heading"><div><h2 id="readiness-title">Readiness checklist</h2>
          <p>{tasks.length - outstanding.length} of {tasks.length} checks complete</p></div><span className="pill">{score}/100 readiness</span></div>
        <ul>{tasks.map(({ label, done, view }) => <li key={label}>
          <button type="button" onClick={() => navigate(view)}><span className={done ? "overview-done" : "overview-todo"}>
            {done ? <Check size={17} aria-hidden="true" /> : <Circle size={17} aria-hidden="true" />}</span>
            <span>{label}<small>{done ? "Complete" : "Needs attention"}</small></span><ChevronRight size={16} aria-hidden="true" /></button>
        </li>)}</ul>
        <details className="overview-score">
          <summary><CircleHelp size={16} aria-hidden="true" /> How the score works</summary>
          <p>The score uses your asset, debt, cover, nomination, legacy, emergency contact, Family Pack and retirement records.</p>
        </details>
      </section>
      <div className="overview-secondary">
        <section className="panel overview-balance" aria-labelledby="overview-balance-title">
          <div className="overview-section-heading"><div><h2 id="overview-balance-title">Assets and liabilities</h2>
            <p>Based on your recorded values.</p></div><button type="button" className="link" onClick={() => navigate("wealth")}>View wealth</button></div>
          {assetsAndDebts > 0 && <div className="overview-balance-bar" aria-hidden="true"><span style={{ width: `${assetRatio}%` }} /></div>}
          <dl><div><dt><span className="overview-icon"><ArrowDownLeft size={17} aria-hidden="true" /></span> Total assets</dt><dd>{amounts(totals.assets)}</dd></div>
            <div><dt><span className="overview-icon"><ArrowUpRight size={17} aria-hidden="true" /></span> Total liabilities</dt><dd>{amounts(totals.debts)}</dd></div></dl>
        </section>
        <section className="panel overview-actions" aria-labelledby="overview-actions-title"><h2 id="overview-actions-title">Quick actions</h2>
          <button type="button" onClick={() => navigate("calculators")}><Calculator size={18} aria-hidden="true" />Financial calculators<ArrowRight size={16} aria-hidden="true" /></button>
          <button type="button" onClick={() => add ? add("asset") : navigate("wealth")}><Landmark size={18} aria-hidden="true" />{add ? "Record an asset" : "View sample wealth"}<ArrowRight size={16} aria-hidden="true" /></button>
          <button type="button" onClick={() => add ? add("policy") : navigate("protection")}><ShieldCheck size={18} aria-hidden="true" />{add ? "Add insurance or takaful" : "View sample cover"}<ArrowRight size={16} aria-hidden="true" /></button>
          <button type="button" onClick={() => add ? add("contact") : navigate("family")}><Users size={18} aria-hidden="true" />{add ? "Add an emergency contact" : "View sample contacts"}<ArrowRight size={16} aria-hidden="true" /></button>
        </section>
        {plan && <button type="button" className="link overview-plan-link" onClick={() => navigate("billing")}>Manage your {plan === "pro" ? "Pro" : plan === "family" ? "Family" : "Free"} plan <ArrowRight size={15} aria-hidden="true" /></button>}
      </div>
    </div>
  </div>;
}
