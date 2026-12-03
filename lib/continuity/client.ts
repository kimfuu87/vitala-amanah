import type { PackSections } from "./pack";

export type Invitation = {
  id: string; recipient_name: string; recipient_email: string; profile_scope: string;
  status: "pending" | "active" | "revoked" | "expired";
  expires_at: string; accepted_at: string | null; last_accessed_at: string | null;
  tested_at: string | null; allow_tasks: boolean; sections: PackSections;
};
export type Task = {
  id: string; title: string; kind: "admission" | "bereavement"; status: "open" | "in_progress" | "done";
  assignee_id: string | null; updated_at: string;
};
export type SharedPack = {
  id: string; recipient_name: string; owner_name: string; expires_at: string;
  sections: PackSections; allow_tasks: boolean; tasks: Task[]; tested_at: string | null;
};

export async function continuity<T>(operation: string, payload: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch("/api/continuity", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ operation, payload }),
    cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Family continuity is temporarily unavailable.");
  return result as T;
}
