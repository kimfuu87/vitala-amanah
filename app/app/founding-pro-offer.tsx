"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/d1/browser";

type Availability = { capacity: number; remaining: number };
type Trial = { ends_at: string; ends_on: string; plan: "pro" | "family"; status: string };
type TrialStatus = Availability & { eligible: boolean; claim: Trial | null };

const date = new Intl.DateTimeFormat("en-MY", { dateStyle: "long", timeZone: "Asia/Kuala_Lumpur" });

function places(status: Availability) {
  return status.remaining === 0 ? "All 20 places have been claimed"
    : `${status.remaining} of ${status.capacity} places remaining`;
}

export function PublicFoundingProOffer({ canSignIn }: { canSignIn: boolean }) {
  const [status, setStatus] = useState<Availability | null>(null);

  useEffect(() => {
    if (!canSignIn) return;
    let active = true;
    const db = createClient();
    void db.rpc("founding_pro_availability").then(({ data, error }) => {
      if (active && !error && data) setStatus(data as Availability);
    });
    return () => { active = false; };
  }, [canSignIn]);

  return <section className="public-section founding-pro-offer" aria-labelledby="founding-pro-title">
    <div><h2 id="founding-pro-title">Six months of Pro, free</h2>
      <p>For the first 20 eligible accounts to claim. No card required or automatic charges.</p>
      {status ? <small>{places(status)}</small> : <small>Claiming opens when the offer goes live.</small>}</div>
    {status && status.remaining > 0 && <Link className="public-primary" href="/login?mode=signup">Get the Pro trial</Link>}
  </section>;
}

export function FoundingProOffer({ onClaim, onStatus }: {
  onClaim: (trial: Trial) => void;
  onStatus?: (trial: Trial | null) => void;
}) {
  const [status, setStatus] = useState<TrialStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState("");

  useEffect(() => {
    let active = true;
    const db = createClient();
    void db.rpc("founding_trial_status").then(({ data, error }) => {
      if (!active || error || !data || !("eligible" in data)) return;
      const result = data as TrialStatus;
      setStatus(result);
      onStatus?.(result.claim);
    });
    return () => { active = false; };
  }, [onStatus]);

  async function claim() {
    if (busy) return;
    setBusy(true);
    setErrorText("");
    try {
      const db = createClient();
      const { data, error } = await db.rpc("claim_founding_pro_trial");
      if (error) {
        const latest = await db.rpc("founding_trial_status");
        if (latest.data && !latest.error) setStatus(latest.data as TrialStatus);
        setErrorText(error.code === "P0001" ? error.message : "We couldn’t claim your place. Please try again.");
        return;
      }
      const result = data as TrialStatus;
      setStatus(result);
      onStatus?.(result.claim);
      if (result.claim?.status === "active") onClaim(result.claim);
    } catch {
      setErrorText("We couldn’t check your claim. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!status || (!status.eligible && !status.claim)) return null;
  const trial = status.claim;
  const active = trial?.status === "active";
  const label = trial?.plan === "family" ? "Family" : "Pro";

  return <section className="panel offer-card" aria-label="Founding trial">
    <div>
      <h2>{trial ? `Your complimentary ${label} trial` : "Six months of Pro, free"}</h2>
      {trial ? <p>{active ? "Trial ends" : "Trial ended"} {date.format(new Date(trial.ends_at))}. Your saved records stay available.</p>
        : <><p>For the first 20 verified Free accounts that claim. Pro access starts today and ends automatically without a charge.</p>
          <small>{places(status)}</small></>}
      {errorText && <p role="alert">{errorText}</p>}
    </div>
    {trial ? <span className="pill" role="status">{active ? "Claimed" : "Ended"}</span>
      : status.remaining > 0 && <button className="primary" onClick={claim} disabled={busy}>
        {busy ? "Claiming…" : "Claim free Pro"}
      </button>}
  </section>;
}
