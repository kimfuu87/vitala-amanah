import assert from "node:assert/strict";
import test from "node:test";
import { closedClaim, deadlineLabel, inactivePolicy, overviewDeadlines } from "../lib/continuity/overview.ts";

test("overview keeps overdue and near-term items in order", () => {
  const dates = ["2027-02-04", "2026-12-05", "", "2025-11-31", "2026-12-04", "2027-02-03"];
  const items = dates.map(date => ({ key: date, title: date, date, view: "reminders" }));
  assert.deepEqual(overviewDeadlines(items, "2026-12-05").map(item => item.date), ["2026-12-04", "2026-12-05", "2027-02-03"]);
  assert.equal(deadlineLabel("2026-12-05", "2026-12-05"), "Due today");
  assert.match(deadlineLabel("2026-12-04", "2026-12-05"), /^Overdue/);
});

test("inactive cover and closed claims are excluded from active summaries", () => {
  assert.equal(inactivePolicy("Lapsed"), true);
  assert.equal(inactivePolicy("Active"), false);
  assert.equal(closedClaim("Approved"), true);
  assert.equal(closedClaim("Pending documents"), false);
});
