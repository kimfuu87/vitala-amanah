"use client";

import { useRef, useState, type FormEvent, type RefObject } from "react";
import { calculators } from "./tools";

export function CalculatorCentre() {
  const [selected, select] = useState(calculators[0].id);
  const formHeading = useRef<HTMLHeadingElement>(null);
  const calculator = calculators.find(tool => tool.id === selected) ?? calculators[0];

  return <div className="calculator-centre">
    <div className="title-row"><div><h1>Financial calculators</h1>
      <p>Use Malaysian ringgit to compare borrowing, savings and household budget scenarios.</p></div></div>
    <div className="calculator-layout">
      <section className="panel calculator-picker" aria-label="Choose a calculator">
        <label htmlFor="calculator-choice">Choose a calculator</label>
        <p className="calculator-list-title">Choose a calculator</p>
        <select id="calculator-choice" value={selected} onChange={event => select(event.target.value)}>
          {calculators.map(tool => <option key={tool.id} value={tool.id}>{tool.title}</option>)}
        </select>
        <div className="calculator-list">
          {calculators.map(tool => <button type="button" key={tool.id} aria-pressed={tool.id === selected}
            onClick={() => { select(tool.id); requestAnimationFrame(() => formHeading.current?.focus()); }}>{tool.title}</button>)}
        </div>
      </section>
      <CalculatorForm key={calculator.id} calculator={calculator} heading={formHeading} />
    </div>
  </div>;
}

function CalculatorForm({ calculator, heading }: {
  calculator: (typeof calculators)[number];
  heading: RefObject<HTMLHeadingElement | null>;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [result, setResult] = useState<ReturnType<typeof calculator.calculate> | null>(null);

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = calculator.inputs.map(field => [field.key, Number(values[field.key])] as const);
    if (data.some(([, value]) => !Number.isFinite(value))) return;
    setResult(calculator.calculate(Object.fromEntries(data)));
  }

  function example() {
    setValues(Object.fromEntries(calculator.inputs.map(field => [field.key, String(field.example)])));
    setResult(calculator.calculate(Object.fromEntries(calculator.inputs.map(field => [field.key, field.example]))));
  }

  return <section className="panel calculator-form">
    <div><h2 ref={heading} tabIndex={-1}>{calculator.title}</h2><p>{calculator.summary}</p></div>
    <form onSubmit={calculate}>
      <div className="calculator-fields">
        {calculator.inputs.map(field => <label key={field.key} htmlFor={`calc-${field.key}`}>
          {field.label} <small>({field.unit})</small>
          <input id={`calc-${field.key}`} type="number" min={field.min} max={field.max}
            step={field.unit === "years" || field.unit === "months" ? 1 : 0.01}
            inputMode={field.unit === "years" || field.unit === "months" ? "numeric" : "decimal"}
            required value={values[field.key] ?? ""} onChange={event => {
              setValues({ ...values, [field.key]: event.target.value });
              setResult(null);
            }} />
        </label>)}
      </div>
      <div className="continuity-actions">
        <button className="primary" type="submit">Calculate</button>
        <button className="secondary" type="button" onClick={example}>Try an example</button>
        <button className="secondary" type="button" onClick={() => { setValues({}); setResult(null); }}>Clear</button>
      </div>
    </form>
    <div role="status" aria-live="polite" aria-atomic="true">
      {typeof result === "string" ? <p className="calculator-message">{result}</p> : result && <dl className="calculator-results">
        {result.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>}
    </div>
    <p className="disclaimer">{calculator.notes}{calculator.source && <> <a href={calculator.source} className="text-link">PIDM’s DSR guide</a></>}</p>
    <p className="disclaimer">The figures you enter are processed in this browser and are cleared when you leave the calculator.</p>
  </section>;
}
