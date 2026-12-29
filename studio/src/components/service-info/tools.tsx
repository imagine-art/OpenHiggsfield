"use client";

import { useState } from "react";
import { estimateSpend, packetText, packets, type ServiceForm } from "@/lib/service-tools";
import css from "./service.module.css";

export function CostPlanner() {
  const [count, setCount] = useState("1");
  const [price, setPrice] = useState("");
  const [other, setOther] = useState("0");
  const result = estimateSpend(count, price, other);
  return <section className={css.panel}>
    <h2>Estimate your monthly costs</h2>
    <p>Use your own numbers in US dollars. This calculation stays on this page. The final charge depends on your provider or hardware use.</p>
    <div className={css.inputs}>
      <label>Runs per month<input inputMode="numeric" maxLength={7} value={count} onChange={event => setCount(event.target.value)}/></label>
      <label>Price per run<input inputMode="decimal" maxLength={14} value={price} onChange={event => setPrice(event.target.value)} placeholder="Enter a rate"/></label>
      <label>Other monthly costs<input inputMode="decimal" maxLength={14} value={other} onChange={event => setOther(event.target.value)}/></label>
    </div>
    <output>{result ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 6 }).format(result.total) + " per month" :
      !price.trim() ? "Enter your price per run to calculate." : "Use a whole number of runs and nonnegative prices with up to six decimals."}</output>
    <button onClick={() => { setCount("1"); setPrice(""); setOther("0"); }}>Clear estimate</button>
  </section>;
}

export function NoteMaker({ kind }: { kind: ServiceForm }) {
  const info = packets[kind];
  const [answers, setAnswers] = useState(["", "", ""]);
  const [copied, setCopied] = useState("");
  const text = packetText(kind, answers);
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = kind + ".txt";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  };
  return <section className={css.panel} id="prepare">
    <h2>{info.name}</h2>
    <p>{info.instructions} Nothing is sent. Leave out private files, passwords and access details.</p>
    {info.fields.map((field, index) => <label key={field}>{field}
      <textarea value={answers[index]} maxLength={800} rows={index ? 3 : 1} onChange={event => {
        setAnswers(answers.map((a, i) => index === i ? event.target.value : a));
        setCopied("");
      }}/>
    </label>)}
    <div>
      <button disabled={!text} onClick={download}>Save note</button>
      <button disabled={!text} onClick={async () => {
        try { await navigator.clipboard.writeText(text); setCopied("Copied"); }
        catch { setCopied("Clipboard unavailable. Save the note instead."); }
      }}>Copy note</button>
    </div>
    <p role="status">{copied || (!text && "Fill in all three fields to save your note.")}</p>
  </section>;
}
