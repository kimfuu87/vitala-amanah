"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { continuity, type Invitation, type Task } from "@/lib/continuity/client";
import { checklistTemplates, officialServices, packFields, type PackSections } from "@/lib/continuity/pack";
import { malaysiaDate } from "@/lib/continuity/reviews";

type Event = { invitation_id: string; kind: string; created_at: string };
type OwnerData = { invitations: Invitation[]; tasks: Task[]; events: Event[]; enabled: boolean };
type Checklist = keyof typeof checklistTemplates;
type LinkDetails = { email: string; link: string };
const statuses = [["open", "To do"], ["in_progress", "In progress"], ["done", "Done"]] as const;
const eventLabels: Record<string, string> = {
  created: "Invitation created", link_refreshed: "New invitation link", pack_updated: "Pack updated",
  accepted: "Invitation accepted", opened: "Pack opened", tested: "Handover confirmed", revoked: "Access revoked",
};
const formatDate = (value: string) => new Intl.DateTimeFormat("en-MY", {
  timeZone: "Asia/Kuala_Lumpur", dateStyle: "medium",
}).format(new Date(value));

export function OwnerContinuity({ scope, sections, dirty, billing, preparePack, tasksOnly = false, showHandover = false }: {
  scope: string; sections: PackSections; dirty?: boolean; billing: () => void; preparePack?: () => void; tasksOnly?: boolean; showHandover?: boolean;
}) {
  const [data, setData] = useState<OwnerData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Invitation | null>(null);
  const [link, setLink] = useState<LinkDetails | null>(null);
  const [copied, setCopied] = useState(false);
  const [checklist, setChecklist] = useState<Checklist>("admission");
  const [title, setTitle] = useState("");
  const [revokeId, setRevokeId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const state = await continuity<OwnerData>("owner", { scope });
    setData(state);
  }, [scope]);

  useEffect(() => { refresh().catch(error => setError(error.message)); }, [refresh]);

  async function act(operation: string, values: Record<string, unknown>, success?: (result: { token?: string }) => void) {
    setBusy(true);
    setError("");
    try {
      const result = await continuity<{ token?: string }>(operation, { ...values, scope });
      success?.(result);
      await refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "The action could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  function linkFor(email: string, token?: string) {
    if (!token) return;
    setLink({ email, link: `${location.origin}/shared#${token}` });
    setCopied(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = editing?.recipient_email ?? String(form.get("email"));
    const submitted = {
      id: editing?.id, name: form.get("name"), email,
      expiry: form.get("expiry") ? `${form.get("expiry")}T23:59:59+08:00` : null,
      allowTasks: form.has("checklist"), sections: form.getAll("section"),
    };
    void act(editing ? "publish" : "create", submitted, result => {
      linkFor(email, result.token);
      setShowForm(false);
      setEditing(null);
    });
  }

  if (!data) return <section className="panel" id={showHandover ? "family-handover" : undefined}><h2>{tasksOnly ? "Family checklists" : "Trusted sharing"}</h2>
    {error ? <><p role="alert">{error}</p><button className="secondary" onClick={() => {
      setError(""); refresh().catch(error => setError(error.message));
    }}>Retry</button></> : <p>Loading…</p>}</section>;

  const available = data.invitations.filter(i => i.allow_tasks && (i.status === "pending" || i.status === "active"));
  const presetDate = new Date(Date.now() + 30 * 86_400_000);
  const fields = packFields.filter(([key]) => sections[key]);

  const currentInvitations = data.invitations.filter(invitation =>
    (invitation.status === "pending" || invitation.status === "active") && Date.parse(invitation.expires_at) > Date.now());
  const confirmed = currentInvitations.some(invitation => invitation.tested_at);

  return <>
    {!tasksOnly && <section className="panel continuity-panel" id={showHandover ? "family-handover" : undefined}>
      {showHandover && <div className="handover-steps">
        <h2>Try a family handover</h2>
        <p>Check whether a trusted person can find what they need while you’re there to help.</p>
        <ol>
          <li><span>{fields.length > 0 ? "Done" : "To do"}</span> Save at least one section in your Family Pack.</li>
          <li><span>{currentInvitations.length > 0 ? "Done" : "To do"}</span> Create an invitation for your trusted person.</li>
          <li><span>{confirmed ? "Confirmed" : "To do"}</span> Send the link and ask them to select “I found what I need.”</li>
        </ol>
      </div>}
      <div className="panel-head"><div>{showHandover ? <h3>Family invitations</h3> : <h2>Family invitations</h2>}
        <p>Choose the sections to share and enter the email your family member uses to sign in with Google.</p></div>
        <Link className="secondary" href="/shared">Shared with me</Link></div>
      {data.enabled ? <div className="continuity-actions">
        <button className="primary" disabled={busy || dirty || !fields.length} onClick={() => {
          setEditing(null); setLink(null); setShowForm(!showForm);
        }}>{showForm && !editing ? "Close invitation" : "Invite by Google email"}</button>
        {!fields.length && (preparePack
          ? <button className="secondary" onClick={preparePack}>Prepare a Family Pack</button>
          : <small>Save at least one section first.</small>)}
      </div> : <div className="continuity-actions"><p>Verified invitations and shared checklists are included with Family.</p>
        <button className="secondary" onClick={billing}>See Family plan</button></div>}
      {showForm && <form className="continuity-form" key={editing?.id ?? "new"} onSubmit={submit}>
        <h3>{editing ? `Update pack for ${editing.recipient_name}` : "Invite a family member"}</h3>
        {!editing && <div className="continuity-fields">
          <label>Name<input name="name" maxLength={100} required /></label>
          <label>Google account email<input name="email" type="email" maxLength={254} autoComplete="email" required /></label>
          <label>Access through<input name="expiry" type="date" min={malaysiaDate()} defaultValue={malaysiaDate(presetDate)} required /></label>
        </div>}
        <fieldset><legend>Which sections can this person read?</legend>
          {fields.map(([key, label]) => <label className="continuity-choice" key={key}>
            <input type="checkbox" name="section" value={key} defaultChecked={Boolean(editing?.sections[key])} />
            <span><b>{label}</b><small>{sections[key]}</small></span>
          </label>)}
        </fieldset>
        <label className="continuity-choice"><input type="checkbox" name="checklist" defaultChecked={editing?.allow_tasks} />
          <span>Let this person see the shared checklist and update tasks assigned to them</span></label>
        <div className="continuity-actions"><button className="primary" disabled={busy || dirty}>{editing ? "Publish selected sections" : "Create invitation link"}</button>
          <button type="button" className="secondary" onClick={() => setShowForm(false)}>Cancel</button></div>
      </form>}
      {link && <div className="continuity-form">
        <h3>Send the invitation to {link.email}</h3>
        <p>Send this private link. Your family member must sign in with the matching Google account to accept it.</p>
        <label>Invitation link<input value={link.link} readOnly onFocus={event => event.currentTarget.select()} /></label>
        <div className="continuity-actions">
          <button className="secondary" onClick={async () => {
            try { await navigator.clipboard.writeText(link.link); setCopied(true); } catch { setError("Select and copy the invitation link from the field."); }
          }}>{copied ? "Link copied" : "Copy link"}</button>
          <a className="primary" href={`mailto:${encodeURIComponent(link.email)}?subject=${encodeURIComponent("Your Vitala Amanah Family Pack invitation")}&body=${encodeURIComponent("I’ve prepared information for you in Vitala Amanah. Open this private invitation and sign in using this email address.\n\n" + link.link)}`}>Open email draft</a>
        </div>
      </div>}
      {data.invitations.length > 0 && <ul className="continuity-list">{data.invitations.map(invitation => <li key={invitation.id}>
        <div><b>{invitation.recipient_name}</b><p>{invitation.recipient_email} · {invitation.status} · Expires {formatDate(invitation.expires_at)}</p>
          {invitation.tested_at ? <small>Handover confirmed {formatDate(invitation.tested_at)}</small>
            : invitation.status === "active" && <small>Ask the recipient to confirm they can find the information.</small>}</div>
        {(invitation.status === "pending" || invitation.status === "active") && <div className="continuity-actions">
          {invitation.status === "pending" && data.enabled && <button className="secondary" disabled={busy} onClick={() => act("rotate", { id: invitation.id }, result => linkFor(invitation.recipient_email, result.token))}>Replace link</button>}
          {data.enabled && <button className="secondary" disabled={busy || dirty} onClick={() => { setEditing(invitation); setShowForm(true); setLink(null); }}>Update sections</button>}
          {revokeId === invitation.id ? <>
            <button className="delete" disabled={busy} onClick={() => act("revoke", { id: invitation.id }, () => { setRevokeId(null); setLink(null); })}>Confirm revoke</button>
            <button className="secondary" onClick={() => setRevokeId(null)}>Keep access</button>
          </> : <button className="delete" disabled={busy} onClick={() => setRevokeId(invitation.id)}>Revoke access</button>}
        </div>}
      </li>)}</ul>}
      {data.events.length > 0 && <details><summary>Access history</summary><ul className="continuity-list">
        {data.events.map((event, index) => <li key={index}><span>{eventLabels[event.kind]} · {data.invitations.find(i => i.id === event.invitation_id)?.recipient_name}</span><time dateTime={event.created_at}>{formatDate(event.created_at)}</time></li>)}
      </ul></details>}
    </section>}
    {tasksOnly && <section className="panel continuity-panel">
      <h2>Family checklists</h2><p>Assign practical responsibilities and see what still needs doing.</p>
      <div className="continuity-actions">{Object.entries(checklistTemplates).map(([key, item]) => <button className={checklist === key ? "primary" : "secondary"}
        key={key} onClick={() => setChecklist(key as Checklist)} aria-pressed={checklist === key}>{item.label}</button>)}</div>
      {!data.enabled && <div className="continuity-actions"><p>Upgrade to Family to save a shared checklist.</p>
        <button className="secondary" onClick={billing}>See Family plan</button></div>}
      {data.enabled && <form className="continuity-actions" onSubmit={event => {
        event.preventDefault();
        void act("add_task", { title, kind: checklist }, () => setTitle(""));
      }}>
        <button type="button" className="secondary" disabled={busy} onClick={() => act("seed_tasks", { kind: checklist })}>Add starter tasks</button>
        <label>New task<input value={title} onChange={event => setTitle(event.target.value)} maxLength={240} required /></label>
        <button className="primary" disabled={busy}>Add task</button>
      </form>}
      <ul className="continuity-list">{data.tasks.filter(task => task.kind === checklist).map(task => <li key={task.id}>
        <b>{task.title}</b><div className="continuity-actions">
          <label>Assigned to<select disabled={busy || !data.enabled} value={available.some(x => x.id === task.assignee_id) ? task.assignee_id! : ""} onChange={event => act("update_task", { id: task.id, assignee: event.target.value || null })}>
            <option value="">Unassigned</option>{available.map(invitation => <option key={invitation.id} value={invitation.id}>{invitation.recipient_name}</option>)}
          </select></label>
          <label>Status<select value={task.status} disabled={busy || !data.enabled} onChange={event => act("update_task", { id: task.id, status: event.target.value })}>
            {statuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <button className="delete" disabled={busy || !data.enabled} onClick={() => {
            if (confirm("Remove this task from the shared checklist?")) void act("remove_task", { id: task.id });
          }}>Remove</button>
        </div></li>)}</ul>
    </section>}
    {error && <p role="alert" className="error">{error}</p>}
  </>;
}

export function OfficialServices() {
  return <section className="panel continuity-panel"><h2>Official services</h2><ul className="continuity-list">
    {officialServices.map(([label, href, description]) => <li key={label}><a href={href} target="_blank" rel="noreferrer">{label}</a><span>{description}</span></li>)}
  </ul></section>;
}
