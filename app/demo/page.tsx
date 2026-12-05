"use client";

import { ArrowLeft } from "lucide-react";
import { WorkspaceShell, type View } from "../app/workspace-shell";
import { WorkspaceDashboard, type DashboardTask } from "../app/workspace-dashboard";
import { useState } from "react";
import { starterFields, starterProgress, type PackKey, type PackSections } from "@/lib/continuity/pack";
import { CalculatorCentre } from "../calculators/calculator-centre";
import type { RecordGroup } from "../app/overview-records";
import { PackContents } from "../app/family-pack";

const sample: PackSections = {
  emergency: "Call Mira first. She can reach the rest of the family.",
  documents: "The policy summary is in the blue folder at home.",
  actions: "",
};

const tasks: DashboardTask[] = [
  { label: "Prepare your Family Pack", description: "Choose what your trusted person can see and try a handover.", done: false, view: "familyPack" },
  { label: "Record your assets", description: "", done: true, view: "wealth" },
  { label: "Add a contact for emergencies", description: "", done: true, view: "family" },
  { label: "Review insurance or takaful", description: "", done: true, view: "protection" },
  { label: "Review your nominations", description: "", done: false, view: "legacy" },
  { label: "Plan for retirement", description: "", done: true, view: "retirement" },
];

const samplePages: Partial<Record<View, { title: string; rows: [string,string][] }>> = {
  wealth: {title:"My Wealth", rows:[["Home","RM 620,000"],["Savings","RM 72,000"],["Investments","RM 53,000"],["Home loan","RM 240,000 outstanding"]]},
  protection: {title:"Protection", rows:[["Family takaful","RM 500,000 recorded cover"],["Renewal review","Due next month"]]},
  family: {title:"Family contacts", rows:[["Mira","First emergency contact"],["Idris","Backup contact"]]},
  legacy: {title:"Legacy and nominations", rows:[["KWSP nomination","Review due"],["Document location","File at home"]]},
  reminders: {title:"Reminders", rows:[["Review policy renewal","Due next month"],["Review the KWSP nomination","Upcoming"]]},
  retirement: {title:"Retirement", rows:[["Target retirement age","60"],["Monthly spending assumption","RM 4,200"]]},
};

const recordGroups: RecordGroup[] = [
  { id: "assets", title: "Assets", view: "wealth", rows: samplePages.wealth!.rows.slice(0,3)
    .map(([title, value]) => ({ id: title, title, value })) },
  { id: "debts", title: "Debts", view: "wealth", rows: [{ id: "home-loan", title: "Home loan", value: "RM 240,000" }] },
  { id: "contacts", title: "Family contacts", view: "family", rows: samplePages.family!.rows
    .map(([title, detail]) => ({ id: title, title, detail })) },
  { id: "cover", title: "Insurance and takaful", view: "protection", rows: [
    { id: "takaful", title: "Family takaful", value: "RM 500,000", detail: "Renewal review due next month" },
  ] },
  { id: "legacy", title: "Legacy and nominations", view: "legacy", rows: [
    { id: "nomination", title: "KWSP nomination", detail: "Review due" },
  ] },
  { id: "retirement", title: "Retirement", view: "retirement", rows: [
    { id: "retirement-plan", title: "Target retirement age 60", detail: "RM 4,200 monthly spending assumption" },
  ] },
];

export default function HandoverDemo() {
  const [view, setView] = useState<View>("home");
  function navigate(next: View) { setView(next); window.scrollTo(0,0); }
  const [draft, setDraft] = useState(sample);
  const [selected, setSelected] = useState<PackKey[]>(["emergency", "actions"]);
  const [stage, setStage] = useState<"build" | "invite" | "open" | "tested" | "revoked">("build");
  const [taskDone, setTaskDone] = useState(false);
  const shared: PackSections = Object.fromEntries(selected.map(key => [key, draft[key]]).filter(([,value]) => value?.trim()));

  const page=samplePages[view];
  const packProgress=starterProgress(draft);
  return <WorkspaceShell sample view={view} navigate={navigate}>
    {view==="home" && <WorkspaceDashboard sample name="Nadia" totals={{assets:745000,debts:240000,coverage:500000}}
      score={packProgress===100?85:75} packProgress={packProgress} reviewCount={2} groups={recordGroups} tasks={tasks.map(task=>task.view==="familyPack"?{...task,done:packProgress===100}:task)} navigate={navigate}/>}
    {view==="calculators" && <CalculatorCentre />}
    {page && <section className="panel continuity-panel demo-data-panel">
      <h1>{page.title}</h1><p>Sample records</p>
      <dl>{page.rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <div><button type="button" className="secondary" onClick={()=>navigate("home")}><ArrowLeft size={17} aria-hidden="true"/> Back to overview</button></div>
    </section>}
    {view==="familyPack" && <section className="panel continuity-panel demo-data-panel">
      <div><h1>Try a family handover</h1><p>This walkthrough uses fictional records. Use sample details only.</p></div>
      {stage === "build" && <>
        <div className="panel-head"><h2>Prepare a sample Family Pack</h2><span className="pill">{starterProgress(draft)}% complete</span></div>
        <div className="continuity-fields">{starterFields.map(([key,label]) => <div className="continuity-field" key={key}>
          <label htmlFor={`demo-${key}`}>{label}</label><textarea id={`demo-${key}`} value={draft[key] ?? ""} maxLength={480}
            onChange={event => setDraft({ ...draft, [key]: event.target.value })} /></div>)}</div>
        <fieldset><legend>Choose what Mira can see</legend>{starterFields.map(([key,label]) => <label className="continuity-choice" key={key}>
          <input type="checkbox" checked={selected.includes(key)} onChange={() => setSelected(
            selected.includes(key) ? selected.filter(item => item !== key) : [...selected, key],
          )} /> {label}</label>)}</fieldset>
        <div><button className="primary" disabled={!Object.keys(shared).length} onClick={() => setStage("invite")}>Preview the invitation</button></div>
      </>}
      {stage === "invite" && <><h2>Mira’s invitation</h2><p>Mira will see the sections you chose. A real invitation is tied to the recipient’s email.</p>
        <PackContents sections={shared} /><div className="continuity-actions">
          <button className="primary" onClick={() => setStage("open")}>Open as Mira</button>
          <button className="secondary" onClick={() => setStage("build")}>Change sections</button></div></>}
      {(stage === "open" || stage === "tested") && <>
        <h2>Mira’s view</h2><PackContents sections={shared} />
        <label className="continuity-choice"><input type="checkbox" checked={taskDone} onChange={event => setTaskDone(event.target.checked)} />
          Mark my task done. Arrange transport.</label>
        <div className="continuity-actions">
          <button className="primary" disabled={stage === "tested"} onClick={() => setStage("tested")}>
            {stage === "tested" ? "Handover confirmed" : "I found what I need"}
          </button>
          <button className="secondary" onClick={() => setStage("revoked")}>Revoke access as owner</button>
        </div>
      </>}
      {stage === "revoked" && <><h2>Access revoked</h2><p>Mira’s view is closed. You can still use your own Family Pack.</p>
        <div><button className="secondary" onClick={() => { setStage("build"); setTaskDone(false); }}>Start again</button></div></>}
    </section>}
  </WorkspaceShell>;
}
