"use client";

import { useState, type ReactNode } from "react";
import { ArrowRight, ChevronDown, Search } from "lucide-react";
import { deadlineLabel, type Deadline } from "@/lib/continuity/overview";
import type { View } from "./workspace-shell";

export type OverviewRecord = { id: string; title: string; detail?: string; value?: string; edit?: () => void };
export type RecordGroup = { id: string; title: string; view: View; rows: OverviewRecord[] };

export function OverviewRecords({ groups, navigate }: { groups: RecordGroup[]; navigate: (view: View) => void }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string[]>([]);
  const search = query.trim().toLowerCase();
  const matching = search ? groups.map(group => ({
    ...group,
    rows: group.rows.filter(row => `${group.title} ${row.title} ${row.detail ?? ""} ${row.value ?? ""}`.toLowerCase().includes(search)),
  })).filter(group => group.rows.length) : groups;
  const allOpen = open.length === groups.length;
  const found = matching.reduce((sum, group) => sum + group.rows.length, 0);

  return <section className="panel overview-records" id="overview-records" tabIndex={-1} aria-labelledby="overview-records-title">
    <div className="overview-section-heading"><div><h2 id="overview-records-title">Your records</h2>
      <p>Search across your current workspace or expand a group to see the records here.</p></div></div>
    <div className="overview-search">
      <label><span className="sr-only">Search all records</span><Search size={17} aria-hidden="true" />
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search all records…" /></label>
      {!search && <button type="button" className="secondary" onClick={() => setOpen(allOpen ? [] : groups.map(group => group.id))}>
        {allOpen ? "Collapse all" : "Expand all"}</button>}
    </div>
    {search && <p role="status" className="overview-search-status">{found === 0 ? "No matching records." : `${found} matching ${found === 1 ? "record" : "records"}`}</p>}
    <div className="overview-record-groups">
      {matching.map(group => {
        const expanded = Boolean(search) || open.includes(group.id);
        return <section className="overview-record-group" key={group.id} aria-label={group.title}>
          <button className="overview-group-toggle" type="button" aria-expanded={expanded} aria-controls={`records-${group.id}`}
            aria-disabled={Boolean(search)} onClick={() => {
              if (search) return;
              setOpen(expanded ? open.filter(id => id !== group.id) : [...open, group.id]);
            }}>
            <b>{group.title}</b><span className="pill">{group.rows.length}</span><ChevronDown size={16} aria-hidden="true" />
          </button>
          <div id={`records-${group.id}`} hidden={!expanded}>
            {expanded && <div className="overview-group-body">
              {group.rows.length ? <ul>{group.rows.map(row => <li key={row.id}>
                <div><b>{row.title}</b>{row.detail && <small>{row.detail}</small>}</div>
                {row.value && <span>{row.value}</span>}
                {row.edit && <button type="button" className="link" onClick={row.edit} aria-label={`Edit ${row.title}`}>Edit</button>}
              </li>)}</ul> : <p>No records added yet.</p>}
              <button type="button" className="link overview-group-link" onClick={() => navigate(group.view)}>
                Open {group.title.toLowerCase()} <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>}
          </div>
        </section>;
      })}
    </div>
  </section>;
}

export function OverviewDeadlines({ deadlines, today, navigate, annualCount, annualReviews }: {
  deadlines: Deadline[]; today: string; navigate: (view: View) => void; annualCount: number; annualReviews?: ReactNode;
}) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? deadlines : deadlines.slice(0, 4);
  return <section className="panel overview-deadlines" id="overview-deadlines" tabIndex={-1} aria-labelledby="overview-deadlines-title">
    <div className="overview-section-heading">
      <div><h2 id="overview-deadlines-title">Needs attention</h2><p>Overdue items and deadlines in the next 60 days.</p></div>
    </div>
    {visible.length > 0 ? <ul>{visible.map(item => <li key={item.key}><button type="button" onClick={() => navigate(item.view)}>
      <span><b>{item.title}</b><small className={item.date < today ? "overview-overdue" : undefined}>{deadlineLabel(item.date, today)}</small></span>
      <ArrowRight size={16} aria-hidden="true" />
    </button></li>)}</ul> : <p className="overview-deadlines-empty">No deadlines in this period.</p>}
    {deadlines.length > 4 && <button type="button" className="link overview-group-link" onClick={() => setShowAll(!showAll)}>
      {showAll ? "Show fewer deadlines" : `Show all ${deadlines.length} deadlines`}
    </button>}
    {annualReviews && <details className="overview-annual">
      <summary>Annual reviews <span className="pill">{annualCount} to check</span></summary>
      {annualReviews}
    </details>}
  </section>;
}
