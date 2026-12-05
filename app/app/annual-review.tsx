"use client";

import { useState } from "react";
import { annualReviewStatus, malaysiaDate, nextAnnualReview } from "@/lib/continuity/reviews";
import type { DocumentRecord } from "./operations";
import type { View } from "./workspace-shell";

type ContactReview = { id: string; name: string; last_reviewed_at?: string | null };
type PolicyReview = { id: string; provider: string; policy_type: string; status: string; last_reviewed_at?: string | null };
type ReviewData = { contacts: ContactReview[]; policies: PolicyReview[]; documents: DocumentRecord[] };
type Category = { table: string; title: string; view: View; items: ReviewItem[] };
type ReviewItem = { id: string; label: string; confirmed?: string | null; scheduled?: string; needsLocation?: boolean };

const formatDate = (value: string) => new Intl.DateTimeFormat("en-MY", { dateStyle: "medium", timeZone: "Asia/Kuala_Lumpur" })
  .format(new Date(value));

function reviewCategories({ contacts, policies, documents }: ReviewData): Category[] {
  return [
    { table: "contacts", title: "Family contacts", view: "family", items: contacts.map(item => ({
      id: item.id, label: item.name, confirmed: item.last_reviewed_at,
    })) },
    { table: "policies", title: "Insurance and takaful", view: "protection", items: policies
      .filter(item => !/cancel|terminat|surrender|lapsed|expired/i.test(item.status))
      .map(item => ({ id: item.id, label: `${item.provider} · ${item.policy_type}`, confirmed: item.last_reviewed_at })) },
    { table: "document_records", title: "Document locations", view: "documents", items: documents.map(item => ({
      id: item.id, label: item.name, confirmed: item.last_confirmed_at, scheduled: item.next_review_date,
      needsLocation: !item.original_location?.trim(),
    })) },
  ];
}

export function annualReviewCount(data: ReviewData) {
  const today = malaysiaDate();
  return reviewCategories(data).flatMap(category => category.items).filter(item =>
    item.needsLocation || annualReviewStatus(item.confirmed, today, item.scheduled) !== "Current").length;
}

export function AnnualReview({ data, navigate, save, embedded = false }: {
  embedded?: boolean;
  data: ReviewData; navigate: (view: View) => void;
  save: (table: string, id: string, values: Record<string, unknown>) => Promise<void>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const today = malaysiaDate();

  async function confirm(category: Category, item: ReviewItem) {
    setBusy(item.id);
    setStatus("");
    try {
      const values = category.table === "document_records"
        ? { last_confirmed_at: today,
          ...(item.scheduled && item.scheduled <= today ? { next_review_date: nextAnnualReview(today) } : {}) }
        : { last_reviewed_at: new Date().toISOString() };
      await save(category.table, item.id, values);
      setStatus(`${item.label} marked current.`);
    } catch {
      setStatus("The review could not be saved. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  return <section className={embedded ? "continuity-panel" : "panel continuity-panel"} aria-label="Annual reviews">
    <div>{!embedded && <h2>Annual reviews</h2>}
      <p>Confirm each record once you’ve checked it. Update any details that have changed before marking it current.</p></div>
    {reviewCategories(data).map(category => {
      const current = category.items.filter(item =>
        !item.needsLocation && annualReviewStatus(item.confirmed, today, item.scheduled) === "Current");
      const pending = category.items.filter(item => !current.includes(item));
      return <section key={category.table} className="annual-review-category">
        <div className="panel-head"><h3>{category.title}</h3>
          <button type="button" className="secondary" onClick={() => navigate(category.view)}>Open records</button></div>
        {category.items.length === 0 && <p>No records added yet.</p>}
        {pending.length > 0 && <ul className="continuity-list">{pending.map(item => <li key={item.id}>
          <div><b>{item.label}</b><p>{item.needsLocation ? "Add the original document location" :
            annualReviewStatus(item.confirmed, today, item.scheduled)}</p></div>
          {item.needsLocation ? <button type="button" className="secondary" onClick={() => navigate("documents")}>Add location</button>
            : <button type="button" className="secondary" disabled={busy !== null} onClick={() => confirm(category, item)}
              aria-label={`Mark ${item.label} current`}>{busy === item.id ? "Saving…" : "Mark current"}</button>}
        </li>)}</ul>}
        {current.length > 0 && <details><summary>{current.length} current</summary><ul className="continuity-list">
          {current.map(item => <li key={item.id}><b>{item.label}</b><span>Confirmed {formatDate(item.confirmed!)}</span></li>)}
        </ul></details>}
      </section>;
    })}
    <div role="status">{status}</div>
  </section>;
}
