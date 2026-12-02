export function safeReturnPath(value?: string | null) {
  if (value === "/shared") return value;
  if (value === "/app") return value;
  return "/onboarding";
}
