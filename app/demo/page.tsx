"use client";

import Link from "next/link";
import { useState } from "react";
import { starterFields, starterProgress, type PackKey, type PackSections } from "@/lib/continuity/pack";
import { PackContents } from "../app/family-pack";

const sample: PackSections = {
  emergency: "Call Mira first. She can reach the rest of the family.",
  documents: "The policy summary is in the blue folder at home.",
  actions: "Confirm who can collect the children. Ask the insurer what documents they need.",
};

export default function HandoverDemo() {
  const [draft, setDraft] = useState(sample);
  const [selected, setSelected] = useState<PackKey[]>(["emergency", "actions"]);
  const [stage, setStage] = useState<"build" | "invite" | "open" | "tested" | "revoked">("build");
  const [taskDone, setTaskDone] = useState(false);
  const shared: PackSections = Object.fromEntries(selected.map(key => [key, draft[key]]).filter(([,value]) => value?.trim()));

  return <main className="continuity-inbox">
    <header className="continuity-inbox-header"><Link className="public-logo" href="/"><span>VA</span> Vitala Amanah</Link><Link className="secondary" href="/">Home</Link></header>
    <section className="panel continuity-panel">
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
    </section>
  </main>;
}
