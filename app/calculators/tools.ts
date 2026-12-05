import { debtPayoff, debtServiceRatio, loanEligibility, loanPayment, savingsGrowth } from "@/lib/finance/calculators";

type Input = { key: string; label: string; unit: "RM" | "%" | "years" | "months"; min: number; max: number; example: number };
type Result = { label: string; value: string };
type Calculator = { id: string; title: string; summary: string; inputs: Input[]; notes: string; source?: string;
  calculate: (inputs: Record<string, number>) => Result[] | string };
const currency = new Intl.NumberFormat("en-MY", { style: "currency", currency: "MYR" });
const rm = (value: number) => currency.format(value);
const percent = (value: number) => `${value.toLocaleString("en-MY", { maximumFractionDigits: 1 })}%`;
const amount = (key: string, label: string, example: number, min = 0): Input =>
  ({ key, label, unit: "RM", example, min, max: 1_000_000_000 });
const years = (example: number, max = 40): Input =>
  ({ key: "years", label: "Term", unit: "years", min: 1, max, example });
const months = (label: string, example: number, max = 600): Input =>
  ({ key: "months", label, unit: "months", min: 1, max, example });
const rate = (label: string, example: number): Input =>
  ({ key: "rate", label, unit: "%", min: 0, max: 100, example });
const income = amount("income", "Monthly take-home income", 5000, 0.01);
const debt = amount("debt", "Total monthly debt payments", 1500);
const pidm = "https://www.pidm.gov.my/finlit/manage-your-financial-commitments/what-is-debt-service-ratio";

export const calculators: Calculator[] = [
  {
    id: "dsr", title: "Debt Service Ratio (DSR)", summary: "See how much of your take-home pay goes to debt.",
    inputs: [income, debt, amount("proposed", "Proposed extra monthly payment (enter 0 if none)", 400)],
    notes: "Use take-home pay after statutory deductions and include bank and non-bank debt payments, such as PTPTN. Lenders may assess income and commitments differently.",
    source: pidm,
    calculate: ({ income, debt, proposed }) => [
      { label: "Current DSR", value: percent(debtServiceRatio(income, debt)) },
      { label: "DSR with proposed payment", value: percent(debtServiceRatio(income, debt + proposed)) },
      { label: "Monthly income left after debts, before living expenses", value: rm(income - debt - proposed) },
    ],
  },
  {
    id: "eligibility", title: "Loan eligibility & affordability (LE)", summary: "Estimate the loan amount a monthly repayment could support.",
    inputs: [income, debt, { key: "ceiling", label: "DSR limit to test", unit: "%", min: 1, max: 100, example: 40 },
      amount("budget", "What you can set aside monthly after debts and living expenses", 350),
      rate("Annual reducing-balance rate", 4.2), years(25)],
    notes: "This is a planning estimate. The budget estimate uses the lower of your DSR room and your monthly budget. Lender approval depends on its own checks and terms. Fees and insurance are excluded.",
    source: pidm,
    calculate: ({ income, debt, ceiling, budget, rate, years }) => {
      const { available, principal } = loanEligibility(income, debt, ceiling, rate, years * 12);
      const payment = Math.min(available, budget);
      return [
        { label: "Loan estimate within your budget", value: rm(available === 0 ? 0 : principal * payment / available) },
        { label: "Monthly payment used for that estimate", value: rm(payment) },
        { label: "Room under the DSR limit alone", value: rm(available) },
      ];
    },
  },
  {
    id: "instalment", title: "Loan instalment", summary: "Estimate monthly payments and total interest.",
    inputs: [amount("principal", "Amount borrowed", 300000, 0.01), rate("Annual reducing-balance rate", 4.2), years(30)],
    notes: "Assumes a fixed reducing-balance rate and equal monthly payments. Fees, insurance and flat-rate offers are excluded.",
    calculate: ({ principal, rate, years }) => {
      const payment = loanPayment(principal, rate, years * 12);
      return [
        { label: "Monthly instalment", value: rm(payment) },
        { label: "Total estimated interest", value: rm(Math.max(0, payment * years * 12 - principal)) },
        { label: "Total estimated repayment", value: rm(payment * years * 12) },
      ];
    },
  },
  {
    id: "payoff", title: "Debt payoff", summary: "See how long one balance may take to clear.",
    inputs: [amount("balance", "Outstanding balance", 8000), rate("Annual interest rate", 18), amount("payment", "Fixed monthly payment", 500, 0.01)],
    notes: "Assumes monthly interest and no new charges, fees or purchases. A card issuer may use a different interest calculation.",
    calculate: ({ balance, rate, payment }) => {
      const result = debtPayoff(balance, rate, payment);
      return result ? [
        { label: "Months to pay off", value: result.months.toLocaleString("en-MY") },
        { label: "Estimated interest", value: rm(result.interest) },
      ] : "This payment does not cover the first month’s interest. Try a higher monthly payment.";
    },
  },
  {
    id: "budget", title: "Monthly budget", summary: "Work out what is left after regular expenses.",
    inputs: [income, debt, amount("essentials", "Monthly essential expenses", 2200), amount("other", "Other monthly spending", 600)],
    notes: "Use monthly averages for occasional expenses, such as annual road tax or school supplies. Count each expense once.",
    calculate: ({ income, debt, essentials, other }) => [
      { label: "Monthly surplus or shortfall", value: rm(income - debt - essentials - other) },
      { label: "Total monthly outgoings", value: rm(debt + essentials + other) },
    ],
  },
  {
    id: "emergency", title: "Emergency fund", summary: "Set a savings buffer based on essential expenses.",
    inputs: [amount("expenses", "Essential monthly expenses", 2600, 0.01), months("Months of expenses to cover", 6, 60),
      amount("saved", "Already set aside", 3000)],
    notes: "Include the essential bills and debt payments you would still need to cover if income stopped.",
    calculate: ({ expenses, months, saved }) => [
      { label: "Target emergency fund", value: rm(expenses * months) },
      { label: "Still to set aside", value: rm(Math.max(0, expenses * months - saved)) },
    ],
  },
  {
    id: "savings", title: "Savings growth", summary: "Project savings with monthly contributions and compound growth.",
    inputs: [amount("initial", "Starting amount", 3000), amount("contribution", "Amount added each month", 250),
      rate("Assumed annual return", 4), years(10, 80)],
    notes: "Uses a constant annual rate compounded monthly, with contributions at the end of each month. Returns can vary. Fees and taxes are excluded.",
    calculate: ({ initial, contribution, rate, years }) => {
      const total = savingsGrowth(initial, contribution, rate, years * 12);
      const contributed = initial + contribution * years * 12;
      return [
        { label: "Projected savings", value: rm(total) },
        { label: "Total put in", value: rm(contributed) },
        { label: "Growth under this assumption", value: rm(Math.max(0, total - contributed)) },
      ];
    },
  },
  {
    id: "goal", title: "Savings goal", summary: "Work out how much to save each month for a target.",
    inputs: [amount("target", "Target amount", 12000, 0.01), amount("saved", "Already saved", 2000), months("Months to reach your goal", 12)],
    notes: "Assumes no interest or investment growth.",
    calculate: ({ target, saved, months }) => [
      { label: "Monthly savings needed", value: rm(Math.ceil(Math.max(0, target - saved) / months * 100) / 100) },
      { label: "Still to save", value: rm(Math.max(0, target - saved)) },
    ],
  },
  {
    id: "inflation", title: "Inflation", summary: "See what the same goods might cost in the future.",
    inputs: [amount("cost", "Cost today", 3000), rate("Assumed annual inflation", 3), years(10, 80)],
    notes: "Uses the same annual inflation rate throughout. Prices for individual items may change at different rates.",
    calculate: ({ cost, rate, years }) => [
      { label: "Estimated future cost", value: rm(cost * (1 + rate / 100) ** years) },
      { label: "Additional amount needed", value: rm(cost * ((1 + rate / 100) ** years - 1)) },
    ],
  },
  {
    id: "net-worth", title: "Net worth", summary: "Compare what you own with what you owe.",
    inputs: [amount("assets", "Current value of all assets", 350000), amount("liabilities", "Outstanding balances of all debts", 220000)],
    notes: "Use current asset values and outstanding debt balances.",
    calculate: ({ assets, liabilities }) => [
      { label: "Estimated net worth", value: rm(assets - liabilities) },
    ],
  },
];
