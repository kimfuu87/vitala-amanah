"use client";

import { malaysiaDate, type Review } from "@/lib/continuity/reviews";

export function ReviewDigest({ reviews, navigate, calendar = false }: { reviews: Review[]; navigate: (kind: Review["kind"]) => void; calendar?: boolean }) {
  const today = malaysiaDate();
  const visible = reviews.slice(0, 10);
  function downloadCalendar() {
    const dateStamp = new Date().toISOString().replace(/[-:]/g,"").split(".")[0] + "Z";
    const label: Record<Review["kind"],string> = { policy:"Review policy renewal", nomination:"Review nomination", pack:"Review Family Pack" };
    const lines = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Vitala Amanah//Family Reviews//EN","CALSCALE:GREGORIAN"];
    for (const review of reviews) {
      const day = (review.date < today ? today : review.date).replace(/-/g,"");
      lines.push("BEGIN:VEVENT", `UID:vitala-${review.key}-${day}@vitala-amanah.app`,`DTSTAMP:${dateStamp}`,`DTSTART;VALUE=DATE:${day}`,
        `SUMMARY:${label[review.kind]}`,"BEGIN:VALARM","TRIGGER:-P1D","ACTION:DISPLAY","DESCRIPTION:Review in Vitala Amanah","END:VALARM","END:VEVENT");
    }
    lines.push("END:VCALENDAR");
    const url=URL.createObjectURL(new Blob([lines.join("\r\n")+"\r\n"],{type:"text/calendar;charset=utf-8"}));
    const link=document.createElement("a");
    link.href=url;link.download="vitala-family-reviews.ics";link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="panel continuity-panel">
    <div className="panel-head"><div><h2>Family review digest</h2><p>Policy renewals, nominations and Family Pack reviews due in the next 60 days.</p></div>
      <span className="pill">{reviews.length} to review</span></div>
    {visible.length ? <ul className="continuity-list">{visible.map(review => <li key={review.key}>
      <div><b>{review.label}</b><p>{review.date < today ? "Overdue · " : ""}{new Intl.DateTimeFormat("en-MY", {
        dateStyle: "medium", timeZone: "Asia/Kuala_Lumpur",
      }).format(new Date(review.date + "T12:00:00+08:00"))}</p></div>
      <button className="secondary" onClick={() => navigate(review.kind)}>Open record</button>
    </li>)}</ul> : <p>Nothing is due in the next 60 days.</p>}
    {reviews.length > visible.length && <small>Showing the {visible.length} earliest reviews.</small>}
    {calendar && reviews.length > 0 && <div><button className="secondary" onClick={downloadCalendar}>Add review reminders to calendar</button></div>}
  </section>;
}
