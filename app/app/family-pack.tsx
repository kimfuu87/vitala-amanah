"use client";

import { useRef, useState } from "react";
import { optionalFields, packFields, packTextLimit, readableSections, starterFields, starterProgress, writePackLines, type PackKey } from "@/lib/continuity/pack";
import { OwnerContinuity } from "./owner-continuity";

export type FamilyPackRecord = {
  id?: string; sections: Record<string, string>; completed_sections: string[];
  updated_at?: string; last_reviewed_at?: string | null; last_pdf_generated_at?: string | null;
};
type Suggestions = Partial<Record<PackKey, string>>;

export function FamilyPack({ record, scope, demo, suggestions, save, billing }: {
  record: FamilyPackRecord | null; scope: string; demo: boolean; suggestions: Suggestions;
  save: (record: FamilyPackRecord) => Promise<void>; billing: () => void;
}) {
  const [draft, setDraft] = useState(record?.sections ?? {});
  const [guided, setGuided] = useState(() => starterProgress(readableSections(record?.sections)) < 100);
  const [step, setStep] = useState(() => Math.max(0, starterFields.findIndex(([key]) => !readableSections(record?.sections)[key])));
  const stepLabel = useRef<HTMLHeadingElement>(null);
  const [advanced, setAdvanced] = useState(false);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [pdfError, setPdfError] = useState("");
  const sections = readableSections(draft);
  const saved = readableSections(record?.sections);
  const keys = Object.keys(sections);
  const complete = starterProgress(sections);
  const dirty = JSON.stringify(sections) !== JSON.stringify(saved);

  function showStep(index: number) {
    setStep(index);
    requestAnimationFrame(() => stepLabel.current?.focus());
  }

  async function persist(review = false, finishGuide = false) {
    setBusy(true);
    setMessage("");
    try {
      await save({
        sections: { ...draft, ...sections },
        completed_sections: keys,
        ...(review ? { last_reviewed_at: new Date().toISOString() } : {}),
      });
      if (finishGuide) setGuided(false);
      setMessage(review ? "Family Pack reviewed and saved." : "Family Pack saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Your changes could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function download(starter = false) {
    setPdfError("");
    setBusy(true);
    try {
      const response = await fetch("/api/reports/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope, reportType: "family-pack", includedSections: starter ? starterFields.map(([key]) => key).filter(key => saved[key]) : Object.keys(saved), redacted: true }),
      });
      if (!response.ok) throw new Error((await response.json()).error || "The PDF could not be generated.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = starter ? "vitala-starter-family-pack.pdf" : "vitala-family-pack.pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setPdfError(error instanceof Error ? error.message : "The PDF could not be generated.");
    } finally {
      setBusy(false);
    }
  }

  function field([key, label, hint]: (typeof packFields)[number]) {
    return <div className="continuity-field" key={key}>
      <label htmlFor={`pack-${key}`}><b>{label}</b><span>{hint}</span></label>
      <textarea id={`pack-${key}`} value={draft[key] ?? sections[key] ?? ""} maxLength={packTextLimit} rows={3}
        onChange={event => setDraft({ ...draft, [key]: event.target.value })} />
      {suggestions[key] && !sections[key] && <button type="button" className="secondary"
        onClick={() => setDraft({ ...draft, [key]: suggestions[key]!.slice(0, packTextLimit) })}>Use organiser records</button>}
    </div>;
  }

  return <>
    <div className="title-row">
      <div><h1>Family Pack</h1><p>Give someone you trust a clear place to start.</p></div>
    </div>
    <section className="panel continuity-panel">
      <div className="panel-head"><div><h2>{guided ? "Set up your Family Pack" : "Three essentials for your family"}</h2>
        <p>{guided ? "Answer three questions. A short answer is enough to get started." : "Update your answers whenever your arrangements change."}</p></div>
        <span className="pill">{complete}% complete</span></div>
      {guided ? <div className="family-pack-steps">
        <h3 ref={stepLabel} tabIndex={-1}>Question {step + 1} of {starterFields.length}</h3>
        {field(starterFields[step])}
        <div className="continuity-actions">
          {step > 0 && <button type="button" className="secondary" onClick={() => showStep(step - 1)}>Back</button>}
          {step < starterFields.length - 1 && <button type="button" className="primary" onClick={() => showStep(step + 1)}>
            {sections[starterFields[step][0]] ? "Next question" : "Skip for now"}
          </button>}
          <button type="button" className={step === starterFields.length - 1 ? "primary" : "secondary"}
            disabled={busy || !dirty} onClick={() => persist(false, true)}>
            {complete === 100 ? "Save Family Pack" : "Save progress"}
          </button>
          <button type="button" className="secondary" onClick={() => setGuided(false)}>Show all questions</button>
        </div>
      </div> : <>
        <div className="continuity-fields">{starterFields.map(field)}</div>
        <div className="continuity-actions">
          <button type="button" className="secondary" onClick={() => setAdvanced(!advanced)} aria-expanded={advanced}>
            {advanced ? "Hide optional sections" : "Add optional sections"}
          </button>
          <button type="button" className="secondary" onClick={() => setGuided(true)}>Open guided setup</button>
        </div>
        {advanced && <div className="continuity-fields">{optionalFields.map(field)}</div>}
      </>}
      <p className="disclaimer">Keep passwords, PINs, full account numbers and identity documents in their original secure location.</p>
      {!guided && <div className="continuity-actions">
        <button className="primary" disabled={busy || !dirty} onClick={() => persist()}>Save Family Pack</button>
        <button className="secondary" disabled={busy || !keys.length} onClick={() => persist(true)}>Mark as reviewed</button>
        <button className="secondary" disabled={!keys.length} aria-expanded={preview} onClick={() => setPreview(!preview)}>
          {preview ? "Close preview" : "Preview pack"}
        </button>
        <button className="secondary" disabled={busy || dirty || !Object.keys(saved).length} onClick={() => download()}>Download PDF</button>
        {starterProgress(saved) > 0 && optionalFields.some(([key]) => saved[key]) &&
          <button className="secondary" disabled={busy || dirty} onClick={() => download(true)}>Download essentials only</button>}
        {!demo && Object.keys(saved).length > 0 && <a className="text-link" href="#family-handover">Go to handover</a>}
      </div>}
      {dirty && <small>Save changes before downloading or updating a shared pack.</small>}
      {message && <p role="status">{message}</p>}
      {pdfError && <p role="alert">{pdfError}</p>}
    </section>
    {preview && <section className="panel continuity-panel" aria-label="Family Pack preview">
      <h2>Pack preview</h2><p>Each invitation can include a selection of these sections.</p>
      <PackContents sections={sections} />
    </section>}
    {!demo ? <OwnerContinuity key={scope} scope={scope} sections={saved} dirty={dirty} billing={billing} showHandover />
      : <section className="panel"><h2>Try a handover</h2><p>Create a private account to invite a trusted person.</p><a className="secondary" href="/login?mode=signup">Create an account</a></section>}
  </>;
}

export function PackContents({ sections }: { sections: Record<string, string> }) {
  const lines = writePackLines(sections, Object.keys(sections));
  return <div className="continuity-contents">{lines.map(({heading, value}) =>
    <article key={heading}><h3>{heading}</h3><p>{value}</p></article>
  )}</div>;
}
