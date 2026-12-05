import Link from "next/link";
import { Brand } from "../brand";
import { ThemeSwitch } from "../appearance";
import { CalculatorCentre } from "./calculator-centre";

export const metadata = {
  title: "Financial Calculators | Vitala Amanah",
  description: "Free Malaysian ringgit tools for debt service ratio, loan affordability, budgeting and savings.",
};

export default function CalculatorsPage() {
  return <main className="public-page public-calculators">
    <header className="calculator-public-nav">
      <Brand href="/" />
      <div className="continuity-actions"><Link href="/login" className="text-link">Sign in</Link><ThemeSwitch /></div>
    </header>
    <CalculatorCentre />
  </main>;
}
