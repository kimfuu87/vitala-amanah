export type Review = { key: string; label: string; date: string; kind: "policy" | "nomination" | "pack" };

export function malaysiaDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

function shiftDate(date: string, days: number) {
  const shifted = new Date(date.slice(0, 10) + "T12:00:00Z");
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return Number.isNaN(shifted.getTime()) ? "" : shifted.toISOString().slice(0, 10);
}

export function upcomingReviews({
  policies, legacy, pack, contacts = [], today = malaysiaDate(),
}: {
  policies: { id: string; provider: string; status: string; renewal_date: string | null }[];
  legacy: { id: string; title: string; record_type: string; review_date: string | null }[];
  pack: { last_reviewed_at?: string | null } | null;
  contacts?: { updated_at?: string }[];
  today?: string;
}): Review[] {
  const rows: Review[] = [];
  for (const policy of policies) {
    if (policy.renewal_date && !/cancel|terminat|surrender|lapsed|expired/i.test(policy.status)) {
      rows.push({ key: policy.id, label: `Review ${policy.provider} renewal`, date: policy.renewal_date, kind: "policy" });
    }
  }
  for (const item of legacy) {
    if (!/nomination/i.test(item.record_type)) continue;
    rows.push({ key: item.id, label: `Review ${item.title}`, date: item.review_date || today, kind: "nomination" });
  }
  if (pack) {
    rows.push({ key: "family-pack", label: "Review your Family Pack and trusted contacts", date: pack.last_reviewed_at && !contacts.some(c => c.updated_at && Date.parse(c.updated_at) > Date.parse(pack.last_reviewed_at!))
      ? shiftDate(pack.last_reviewed_at, 365) : today, kind: "pack" });
  }
  const horizon = shiftDate(today, 60);
  return rows.filter(row => row.date && row.date <= horizon).sort((a, b) => a.date.localeCompare(b.date));
}

export function nextAnnualReview(confirmed: string) {
  const parsed = new Date(confirmed);
  if (!Number.isFinite(parsed.getTime())) return "";
  const date = malaysiaDate(parsed);
  const [year, month, day] = date.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year + 1, month, 0)).getUTCDate();
  return `${year + 1}-${date.slice(5, 7)}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
}

export function annualReviewStatus(confirmed: string | null | undefined, today = malaysiaDate(), scheduled?: string | null) {
  const annualDate = confirmed ? nextAnnualReview(confirmed) : "";
  if (!annualDate) return "Never confirmed";
  if (annualDate <= today || (scheduled && scheduled <= today)) return "Review due";
  return "Current";
}
