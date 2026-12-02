"use client";

import { useState } from "react";
import { packFields, writePackLines, type PackSections } from "@/lib/continuity/pack";

const professional = [
  ["owner","Owner information"],["family","Dependants"],["contacts","Emergency and trusted contacts"],
  ["protection","Insurance and takaful"],["assets","Asset summary"],["liabilities","Liabilities and commitments"],
  ["legacy","Legacy and nominations"],["professionals","Professional contacts"],["documents","Original documents"],
  ["instructions","Owner instructions"],
];

export function ReportsCentre({ scope, pack, paid }: { scope: string; pack: PackSections; paid: boolean }) {
  const [reportType,setReportType] = useState<"family-pack"|"professional-review">("family-pack");
  const [excluded,setExcluded] = useState<string[]>([]);
  const [redacted,setRedacted] = useState(true);
  const [working,setWorking] = useState(false);
  const [message,setMessage] = useState("");
  const isFamily = reportType === "family-pack";
  const sections = isFamily ? packFields.filter(([id]) => pack[id]).map(([id,label]) => [id,label]) : professional;
  const included = sections.map(([id]) => id).filter(id => !excluded.includes(id));
  function changeReport(next: typeof reportType) { setReportType(next); setExcluded([]); setMessage(""); setRedacted(true); }

  async function generate() {
    setWorking(true);
    setMessage("");
    try {
      const response = await fetch("/api/reports/generate", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope, reportType, includedSections: included, redacted }),
      });
      if (!response.ok) throw new Error((await response.json()).error || "Report could not be generated.");
      const url = URL.createObjectURL(await response.blob()), link = document.createElement("a");
      link.href = url;
      link.download = `vitala-${reportType}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage("Report generated.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Report could not be generated.");
    } finally { setWorking(false); }
  }

  return <><div className="title-row"><div><h1>Reports</h1><p>Download a Family Pack or prepare a summary for a professional.</p></div></div>
    <section className="panel continuity-panel"><div className="continuity-actions">
      <button className={isFamily ? "primary" : "secondary"} onClick={() => changeReport("family-pack")}>Family Pack</button>
      <button className={!isFamily ? "primary" : "secondary"} onClick={() => changeReport("professional-review")}>Professional review</button></div>
      {!isFamily && !paid ? <p>Professional review reports are available on Pro and Family.</p> : <>
        {!sections.length && <p>Save a few Family Pack sections first.</p>}
        {sections.length > 0 && <fieldset><legend>Include in the report</legend>{sections.map(([id,label]) =>
          <label className="continuity-choice" key={id}><input type="checkbox" checked={!excluded.includes(id)}
            onChange={() => setExcluded(items => items.includes(id) ? items.filter(item => item !== id) : [...items,id])} /> {label}</label>)}</fieldset>}
        {!isFamily && <label><input type="checkbox" checked={redacted} onChange={event => setRedacted(event.target.checked)} /> Mask structured amounts and identifiers</label>}
        {isFamily && <div className="continuity-contents">{writePackLines(pack,included).map(line =>
          <article key={line.heading}><h3>{line.heading}</h3><p>{line.value}</p></article>)}</div>}
        <div className="continuity-actions"><button className="primary" disabled={working || !included.length} onClick={generate}>
          {working ? "Generating…" : "Download PDF"}</button></div>
      </>}
      {message && <p role="status">{message}</p>}
    </section>
  </>;
}
