"use client";

import { ArrowLeft, ArrowRight, ChartNoAxesCombined, FolderHeart, Landmark, UserRound, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createClient } from "@/lib/d1/browser";
import { ThemeSwitch } from "../appearance";
import { Brand } from "../brand";

const workspaces = [
  { id: "individual", icon: UserRound, title: "Individual", detail: "Start with your own records." },
  { id: "family", icon: Users, title: "Family", detail: "Organise with family responsibilities in mind." },
] as const;

const goals = [
  { id: "family_continuity", icon: FolderHeart, title: "Prepare my family", detail: "Create your first Family Pack." },
  { id: "organise_assets", icon: Landmark, title: "Organise assets and debts", detail: "Start a record of what you own and owe." },
  { id: "retirement", icon: ChartNoAxesCombined, title: "Plan for retirement", detail: "Review your spending and savings assumptions." },
] as const;

export default function Onboarding() {
  const db = useMemo(() => createClient(), []);
  const router = useRouter();
  const [accountType, setAccountType] = useState("individual");
  const [goal, setGoal] = useState("family_continuity");
  const [name, setName] = useState("");
  const [step, setStep] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void db.auth.getUser().then(async ({ data }) => {
      if (!active || !data.user) return;
      const { data: profile } = await db.from("profiles").select("full_name,onboarding_complete").eq("id", data.user.id).maybeSingle();
      if (!active) return;
      if (profile?.onboarding_complete && profile.full_name?.trim()) router.replace("/app");
      else setName(current => current || String(profile?.full_name || data.user.user_metadata?.full_name || data.user.user_metadata?.name || "").trim());
    });
    return () => { active = false; };
  }, [db, router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!name.trim()) {
      setStep(1);
      setError("Enter the name you’d like to use.");
      return;
    }
    if (step === 1) { setStep(2); return; }
    setBusy(true);
    try {
      const { data: { user } } = await db.auth.getUser();
      if (!user) return router.replace("/login");
      const { error } = await db.from("profiles").upsert({
        id: user.id, full_name: name.trim(), account_type: accountType, primary_goal: goal, onboarding_complete: true,
      });
      if (error) throw error;
      router.replace(goal === "family_continuity" ? "/app?view=familyPack" : "/app");
    } catch {
      setError("We couldn’t save your setup. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="public-page onboarding-wrap">
    <div className="appearance-header"><Brand /><ThemeSwitch /></div>
    <section className="onboarding onboarding-refresh">
      <div className="onboarding-steps" aria-label="Setup progress">
        <span aria-current={step === 1 ? "step" : undefined}>1. Workspace</span>
        <span aria-current={step === 2 ? "step" : undefined}>2. First goal</span>
      </div>
      <h1>{step === 1 ? "Set up your workspace" : "What would you like to do first?"}</h1>
      <p>{step === 1 ? "Your records belong to your own account." : "We’ll use this to suggest your first action on the overview."}</p>
      <form className="panel onboarding-form" onSubmit={submit}>
        {step === 1 ? <>
          <label className="onboarding-name">Preferred name<input value={name} onChange={event => setName(event.target.value)} autoComplete="name" maxLength={100} required /></label>
          <fieldset><legend>Workspace type</legend>{workspaces.map(({ id, icon: Icon, title, detail }) =>
            <label className="onboarding-choice" key={id}><input type="radio" name="workspace" checked={accountType === id} onChange={() => setAccountType(id)} />
              <Icon size={19} aria-hidden="true" /><span><b>{title}</b><small>{detail}</small></span></label>)}</fieldset>
        </> : <fieldset><legend>Choose a goal</legend>{goals.map(({ id, icon: Icon, title, detail }) =>
          <label className="onboarding-choice" key={id}><input type="radio" name="goal" checked={goal === id} onChange={() => setGoal(id)} />
            <Icon size={19} aria-hidden="true" /><span><b>{title}</b><small>{detail}</small></span></label>)}</fieldset>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="onboarding-actions">
          {step === 2 && <button type="button" className="secondary" disabled={busy} onClick={() => { setStep(1); setError(""); }}>
            <ArrowLeft size={17} aria-hidden="true" /> Back
          </button>}
          <button className="primary" type="submit" disabled={busy}>{busy ? "Saving…" : step === 1 ? "Continue" : "Create my workspace"}
            <ArrowRight size={17} aria-hidden="true" /></button>
        </div>
      </form>
    </section>
  </main>;
}
