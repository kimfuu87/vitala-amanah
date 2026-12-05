"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, FolderHeart, LayoutDashboard, Search } from "lucide-react";

const steps = [
  { title: "Start on Overview", icon: LayoutDashboard, text: "See your financial totals, Family Pack progress and upcoming deadlines. Start with the next step or use Quick actions to add a record." },
  { title: "Find a record without switching pages", icon: Search, text: "Under Your records, search by name or open a group to see the details on Overview. Edit supported records right from the list." },
  { title: "Give your family a place to start", icon: FolderHeart, text: "The Family Pack guides you through who to call, where originals are kept and what to do first. Start with one answer and come back anytime." },
];

export function WorkspaceTour({ dismiss, openPack }: { dismiss: () => void; openPack: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState(0);
  const { title, icon: Icon, text } = steps[step];
  const last = step === steps.length - 1;

  useEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    modal.showModal();
    return () => { if (modal.open) modal.close(); };
  }, []);

  useEffect(() => { heading.current?.focus(); }, [step]);

  function finish(action = dismiss) {
    dialog.current?.close();
    action();
  }

  return <dialog className="workspace-tour" ref={dialog} aria-labelledby="tour-title" aria-describedby="tour-text"
    onCancel={event => { event.preventDefault(); finish(); }}>
    <div className="tour-content">
      <span className="overview-icon"><Icon size={24} aria-hidden="true" /></span>
      <p className="tour-step">Quick tour · {step + 1} of {steps.length}</p>
      <progress aria-label="Tour progress" value={step + 1} max={steps.length} />
      <h2 id="tour-title" ref={heading} tabIndex={-1}>{title}</h2>
      <p id="tour-text">{text}</p>
      <div className="tour-actions">
        <button type="button" className="secondary" onClick={() => finish()}>{last ? "Done" : "Skip tour"}</button>
        {step > 0 && <button type="button" className="secondary" onClick={() => setStep(step - 1)}>Back</button>}
        {last ? <button type="button" className="primary" onClick={() => finish(openPack)}>Open Family Pack <ArrowRight size={17} aria-hidden="true" /></button>
          : <button type="button" className="primary" onClick={() => setStep(step + 1)}>Next <ArrowRight size={17} aria-hidden="true" /></button>}
      </div>
    </div>
  </dialog>;
}
