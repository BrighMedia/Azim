"use client";
import { useState } from "react";
import { dmyShort, inr } from "@/lib/format";

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const lakh = (v: number) => (v >= 100000 ? `₹${(v / 100000).toFixed(2)} L` : v >= 1000 ? `₹${(v / 1000).toFixed(1)}k` : inr(v));

/** Sales by month (horizontal bars, as in the design) or by day, switchable. */
export default function SalesChart({ months, days }: { months: { m: string; v: number; n: number }[]; days: { d: string; v: number; n: number }[] }) {
  const [view, setView] = useState<"months" | "days">("months");
  const maxM = Math.max(1, ...months.map((m) => m.v));
  const maxD = Math.max(1, ...days.map((d) => d.v));
  const total = months.reduce((a, m) => a + m.v, 0);
  const count = months.reduce((a, m) => a + m.n, 0);
  const growth = months.length > 1 && months[0].v > 0 ? ((months[months.length - 1].v / months[0].v - 1) * 100) : null;
  const btn = (on: boolean) => `min-h-10 cursor-pointer rounded-[10px] px-4 text-[14px] font-semibold ${on ? "border-0 bg-brand text-white" : "border border-[#D8DEE8] bg-white text-[#334155]"}`;
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-bold tracking-tight">{view === "months" ? "Sales by month" : "Sales by day"}</h2>
          <p className="mt-0.5 text-[13px] text-muted">{view === "months" ? `Estimates billed, last ${months.length} months` : `Last ${days.length} selling days`}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" aria-pressed={view === "months"} onClick={() => setView("months")} className={btn(view === "months")}>{months.length} months</button>
          <button type="button" aria-pressed={view === "days"} onClick={() => setView("days")} className={btn(view === "days")}>{days.length} days</button>
        </div>
      </div>
      {view === "months" ? (
        <div className="mt-5 flex flex-col gap-3.5">
          {months.map((m, i) => {
            const prev = i > 0 ? months[i - 1].v : 0;
            const ch = prev > 0 ? ((m.v / prev - 1) * 100) : null;
            const mi = Number(m.m.slice(5, 7)) - 1;
            return (
              <div key={m.m}>
                <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[14px]">
                  <span><b className="font-semibold">{MONTH_LONG[mi]}</b><span className="text-[12px] text-muted"> · {m.n} estimates</span></span>
                  <span className="flex items-baseline gap-2.5">
                    {ch !== null ? <span className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${ch >= 0 ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger"}`}>{ch >= 0 ? "+" : ""}{ch.toFixed(1)}%</span> : null}
                    <b className="tnum font-bold">{lakh(m.v)}</b>
                  </span>
                </div>
                <div className="h-[30px] overflow-hidden rounded-[10px] bg-[#F1F4F9]"><div className="h-full rounded-[10px] bg-gradient-to-r from-brand to-[#3B82F6]" style={{ width: `${(m.v / maxM) * 100}%` }} /></div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mt-5 flex h-[236px] items-end gap-1.5 sm:gap-2">
          {days.map((d, i) => (
            <div key={d.d} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
              <span className="tnum text-[11px] text-muted">{Math.round(d.v / 1000)}k</span>
              <div className="w-full max-w-[38px] rounded-t-lg rounded-b-[4px]" style={{ height: Math.max(4, (d.v / maxD) * 170), background: i === days.length - 1 ? "#1D5FB0" : "#BFD3EE" }} title={`${dmyShort(d.d)}: ${inr(d.v)}, ${d.n} estimates`} />
              <span className="whitespace-nowrap text-[11px] text-muted">{dmyShort(d.d).replace(/ \w+$/, "")}</span>
            </div>
          ))}
        </div>
      )}
      <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[#EEF2F7] pt-5 sm:grid-cols-4">
        <div className="rounded-2xl bg-[#EFF5FF] p-3.5 text-center"><div className="tnum text-[19px] font-extrabold">{lakh(total)}</div><div className="text-[12px] text-[#475569]">Sales, {months.length} months</div></div>
        <div className="rounded-2xl bg-ok-soft p-3.5 text-center"><div className="tnum text-[19px] font-extrabold">{growth === null ? "—" : `${growth >= 0 ? "+" : ""}${growth.toFixed(1)}%`}</div><div className="text-[12px] text-[#475569]">{months.length > 1 ? `${MONTH[Number(months[0].m.slice(5, 7)) - 1]} to ${MONTH[Number(months[months.length - 1].m.slice(5, 7)) - 1]}` : "Growth"}</div></div>
        <div className="rounded-2xl bg-plum-soft p-3.5 text-center"><div className="tnum text-[19px] font-extrabold">{lakh(months.length ? total / months.length : 0)}</div><div className="text-[12px] text-[#475569]">Average a month</div></div>
        <div className="rounded-2xl bg-buy-soft p-3.5 text-center"><div className="tnum text-[19px] font-extrabold">{count.toLocaleString("en-IN")}</div><div className="text-[12px] text-[#475569]">Estimates</div></div>
      </div>
    </div>
  );
}
