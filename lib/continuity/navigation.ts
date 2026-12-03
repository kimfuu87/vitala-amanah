export function safeReturnPath(value?: string | null) {
  if (value === "/shared") return value;
  if (value === "/app" || value === "/admin") return value;
  return "/onboarding";
}
