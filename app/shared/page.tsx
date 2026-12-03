"use client";

import Link from "next/link";
import { ThemeSwitch } from "../appearance";
import { Brand } from "../brand";
import { useCallback, useEffect, useState } from "react";
import { continuity, type SharedPack } from "@/lib/continuity/client";
import { checklistTemplates } from "@/lib/continuity/pack";
import { PackContents } from "../app/family-pack";

type InboxEntry = Pick<SharedPack, "id" | "owner_name" | "expires_at">;
const invitationKey = "vitala-pending-family-invitation";
const malaysiaTime = new Intl.DateTimeFormat("en-MY", { dateStyle: "long", timeZone: "Asia/Kuala_Lumpur" });

export default function SharedWithMe() {
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [inbox, setInbox] = useState<InboxEntry[]>([]);
  const [pack, setPack] = useState<SharedPack | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tested, setTested] = useState(false);

  const loadInbox = useCallback(async () => {
    try {
      const entries = await continuity<InboxEntry[]>("inbox");
      setSignedIn(true);
      setInbox(entries);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("Sign in")) setSignedIn(false);
      else { setSignedIn(true); setError(error instanceof Error ? error.message : "Could not open your inbox."); }
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    const offered = location.hash.slice(1);
    if (offered) {
      history.replaceState(null, "", "/shared");
      if (/^[a-f0-9]{64}$/.test(offered)) sessionStorage.setItem(invitationKey, offered);
      else setError("This invitation link is invalid.");
    }
    setToken(sessionStorage.getItem(invitationKey) ?? "");
    void loadInbox();
  }, [loadInbox]);

  const packId = pack?.id;
  useEffect(() => {
    if (!packId) return;
    let current = true;
    const refresh = async () => {
      try {
        const result = await continuity<SharedPack>("open", { id: packId });
        if (current) setPack(result);
      } catch {
        if (current) { setPack(null); setError("This Family Pack is unavailable. Refresh the inbox to check your access."); }
      }
    };
    const poll = window.setInterval(refresh, 30_000);
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      current = false;
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [packId]);

  async function open(id: string) {
    const result = await continuity<SharedPack>("open", { id });
    setPack(result);
    setTested(Boolean(result.tested_at));
  }

  async function act(run: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await run(); }
    catch (error) { setError(error instanceof Error ? error.message : "This action is temporarily unavailable."); }
    finally { setBusy(false); }
  }

  return <main className="continuity-inbox">
    <header className="continuity-inbox-header appearance-header"><Brand /><div className="workspace-header-tools"><ThemeSwitch />
      {signedIn && <Link className="secondary" href="/app">My organiser</Link>}</div></header>
    <section className="panel continuity-panel">
      <h1>Shared with me</h1>
      <p>Open a Family Pack someone has chosen to share with you.</p>
      {!ready && <p>Checking access…</p>}
      {ready && !signedIn && <div className="continuity-actions">
        <Link className="primary" href="/login?next=/shared">Sign in</Link>
        <Link className="secondary" href="/login?mode=signup&next=/shared">Create an account</Link>
        <small>Use the email address that received the invitation.</small>
      </div>}
      {signedIn && token && <div className="continuity-actions">
        <button className="primary" disabled={busy} onClick={() => act(async () => {
          const { id } = await continuity<{ id: string }>("accept", { token });
          sessionStorage.removeItem(invitationKey);
          setToken("");
          await loadInbox();
          await open(id);
        })}>Accept invitation</button>
        <Link className="secondary" href="/login?next=/shared&switch=1">Use another account</Link>
        <button className="secondary" onClick={() => { sessionStorage.removeItem(invitationKey); setToken(""); }}>Dismiss</button>
      </div>}
      {signedIn && inbox.length > 0 && <ul className="continuity-list">{inbox.map(entry => <li key={entry.id}>
        <div><b>{entry.owner_name}</b><p>Access through {malaysiaTime.format(new Date(entry.expires_at))}</p></div>
        <button className="secondary" disabled={busy} onClick={() => act(() => open(entry.id))}>Open Family Pack</button>
      </li>)}</ul>}
      {signedIn && !token && !inbox.length && <p>No current Family Packs have been shared with this account.</p>}
      {signedIn && <button className="secondary" disabled={busy} onClick={() => { setError(""); void loadInbox(); }}>Refresh inbox</button>}
      {error && <p role="alert">{error}</p>}
    </section>
    {pack && <section className="panel continuity-panel">
      <div className="panel-head"><div><h2>{pack.owner_name}’s Family Pack</h2>
        <p>Shared with {pack.recipient_name} · Access through {malaysiaTime.format(new Date(pack.expires_at))}</p></div>
        <button className="secondary" onClick={() => setPack(null)}>Close pack</button></div>
      <PackContents sections={pack.sections} />
      <div className="continuity-actions"><button className="primary" disabled={busy || tested} onClick={() => act(async () => {
        const result = await continuity<SharedPack>("test", { id: pack.id });
        setPack(result);
        setTested(true);
      })}>{tested ? "Handover confirmed" : "I found what I need"}</button>
        <small>Confirm this when you can find the information. The owner will see your confirmation.</small></div>
      {pack.allow_tasks && Object.entries(checklistTemplates).map(([kind, item]) => {
        const tasks = pack.tasks.filter(task => task.kind === kind);
        return tasks.length > 0 && <section key={kind}>
          <h3>{item.label}</h3>
          <ul className="continuity-list">{tasks.map(task => <li key={task.id}>
            <b>{task.title}</b>
            {task.assignee_id === pack.id ? <label>Status for my task<select value={task.status} disabled={busy} onChange={event => {
              const status = event.target.value;
              void act(async () => { await continuity("update_task", { id: task.id, shareId: pack.id, status }); await open(pack.id); });
            }}><option value="open">To do</option><option value="in_progress">In progress</option><option value="done">Done</option></select></label>
            : <span>{task.status === "open" ? "To do" : task.status === "done" ? "Done" : "In progress"}</span>}
          </li>)}</ul>
        </section>;
      })}
    </section>}
  </main>;
}
