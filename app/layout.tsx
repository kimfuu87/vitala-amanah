import type { Metadata } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/newsreader";
import { AppearanceProvider } from "./appearance";
import { appearanceScript } from "@/lib/appearance-script";
import "./globals.css";
import "./continuity.css";
import "./calculators/calculators.css";
import "./auth.css";
import "./demo.css";
import "./navigation.css";
import "./public.css";
import "./family-pack.css";
import "./vitala-guide.css";
import "./operations.css";
import "./refresh.css";

export const metadata: Metadata = {
  title: "Vitala Amanah | Life, wealth and legacy",
  description: "A Malaysian-first family wealth and legacy organiser.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: appearanceScript }} /></head>
      <body><AppearanceProvider>{children}</AppearanceProvider></body>
    </html>
  );
}
