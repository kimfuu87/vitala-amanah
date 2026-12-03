import type { ReactNode } from "react";
import { requireAccount } from "@/lib/d1/require-account";

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: ReactNode }) {
  await requireAccount("/admin");
  return children;
}
