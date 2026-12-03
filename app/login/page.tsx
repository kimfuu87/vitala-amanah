"use client";

import Link from "next/link";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { signIn, signOut } from "next-auth/react";
import { useEffect, useState } from "react";
import { ThemeSwitch } from "../appearance";
import { Brand } from "../brand";
import { safeReturnPath } from "@/lib/continuity/navigation";

export default function LoginPage(){
  const [next,setNext]=useState("/onboarding");
  const [mode,setMode]=useState<"signin"|"signup">("signin");
  const [ready,setReady]=useState<boolean|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");

  useEffect(()=>{
    const search=new URLSearchParams(location.search);
    setNext(safeReturnPath(search.get("next")));
    if(search.get("mode")==="signup")setMode("signup");
    if(search.get("switch")==="1")void signOut({redirect:false});
    void fetch("/api/auth/status").then(response=>response.json()).then(result=>setReady(!!result.google))
      .catch(()=>setReady(false));
  },[]);

  async function continueWithGoogle(){
    setBusy(true);setError("");
    try{await signIn("google",{redirectTo:next});}
    catch{setError("Sign-in couldn’t start. Try again.");setBusy(false);}
  }

  return <main className="auth-page">
    <section className="auth-brand"><Brand/><div><h1>Give your family<br/>a clear place to start.</h1>
      <p>Keep the information that matters organised in one calm, practical family plan.</p>
      <ul><li>Malaysian-first wealth records</li><li>Protection and legacy checklists</li><li>Share selected sections with trusted people</li></ul></div>
      <small>Vitala Amanah helps you organise information for your family.</small>
    </section>
    <section className="auth-panel"><div className="auth-card">
      <div className="auth-tools"><Link href="/" className="back-link">← Back to Vitala Amanah</Link><ThemeSwitch/></div>
      <h2>{mode==="signup"?"Create your workspace":"Welcome back"}</h2>
      <p>{next==="/shared"?"Use the Google account that matches the invited email address.":"Use your verified Google account to access your private organiser."}</p>
      {error&&<p className="auth-message" role="alert">{error}</p>}
      {ready===false&&<p className="auth-message">Google sign-in will open when account setup is complete.</p>}
      {ready!==false&&<button className="primary auth-submit" type="button" onClick={continueWithGoogle} disabled={busy||!ready}>
        <ShieldCheck size={17} aria-hidden="true"/>{busy?"Connecting…":"Continue with Google"}</button>}
      {next!=="/shared"&&<Link className="secondary auth-demo-link" href="/demo">Explore the sample workspace <ArrowUpRight size={17} aria-hidden="true"/></Link>}
    </div></section>
  </main>;
}
