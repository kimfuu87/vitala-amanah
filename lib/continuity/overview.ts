const dayPattern = /^\d{4}-\d{2}-\d{2}$/;

export const inactivePolicy = (status: string) => /cancel|terminat|surrender|lapsed|expired/i.test(status);
export const closedClaim = (status: string) => /^(approved|declined|closed)$/i.test(status);

export type Deadline = {
  key: string;
  title: string;
  date: string;
  view: "reminders" | "claims" | "documents" | "protection" | "legacy" | "familyPack";
};

export function overviewDeadlines(items: Deadline[], today: string) {
  const end = new Date(today + "T12:00:00Z");
  end.setUTCDate(end.getUTCDate() + 60);
  const horizon = end.toISOString().slice(0, 10);
  return items.filter(item => {
    if (!dayPattern.test(item.date) || item.date > horizon) return false;
    const parsed = new Date(item.date + "T12:00:00Z");
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === item.date;
  }).sort((a, b) => a.date.localeCompare(b.date));
}

export function deadlineLabel(date: string, today: string) {
  const formatted = new Intl.DateTimeFormat("en-MY", { dateStyle: "medium", timeZone: "Asia/Kuala_Lumpur" })
    .format(new Date(date + "T12:00:00+08:00"));
  return date < today ? `Overdue · ${formatted}` : date === today ? "Due today" : formatted;
}
