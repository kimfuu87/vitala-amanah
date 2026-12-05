export function debtServiceRatio(netIncome: number, monthlyDebt: number) {
  return monthlyDebt / netIncome * 100;
}

function monthlyRate(annualRate: number) {
  return annualRate / 1200;
}

function presentValueFactor(annualRate: number, months: number) {
  const rate = monthlyRate(annualRate);
  return rate === 0 ? months : -Math.expm1(-months * Math.log1p(rate)) / rate;
}

export function loanPayment(principal: number, annualRate: number, months: number) {
  return principal / presentValueFactor(annualRate, months);
}

export function loanEligibility(netIncome: number, debt: number, ceiling: number, annualRate: number, months: number) {
  const available = Math.max(0, netIncome * (ceiling / 100) - debt);
  return { available, principal: available * presentValueFactor(annualRate, months) };
}

export function debtPayoff(balance: number, annualRate: number, payment: number) {
  if (balance === 0) return { months: 0, interest: 0 };
  const rate = monthlyRate(annualRate);
  if (payment <= balance * rate) return null;

  const exactMonths = rate === 0
    ? balance / payment
    : -Math.log1p(-(balance * rate) / payment) / Math.log1p(rate);
  const months = Math.max(1, Math.ceil(exactMonths - 1e-9));
  const fullPayments = months - 1;
  const elapsedGrowth = Math.expm1(fullPayments * Math.log1p(rate));
  const remaining = rate === 0
    ? balance - fullPayments * payment
    : balance + elapsedGrowth * (balance - payment / rate);
  const total = fullPayments * payment + Math.max(0, remaining) * (1 + rate);
  return { months, interest: Math.max(0, total - balance) };
}

export function savingsGrowth(initial: number, contribution: number, annualRate: number, months: number) {
  const rate = monthlyRate(annualRate);
  const growth = Math.expm1(months * Math.log1p(rate));
  return initial * (1 + growth) + contribution * (rate === 0 ? months : growth / rate);
}
