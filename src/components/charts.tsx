import type { ReactNode } from "react";
import { inr } from "@/lib/format";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Nov", with the year only on January so twelve months fit on a phone. */
export const monthLabel = (ym: string) => (ym.slice(5, 7) === "01" ? `Jan ${ym.slice(2, 4)}` : MONTHS[Number(ym.slice(5, 7)) - 1]);

export function Stat({ label, value, sub, tone, children }: { label: string; value: string; sub?: string; tone?: "good" | "bad"; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-[14px] border border-line bg-white p-4 sm:p-5">
      <span className="text-[13px] font-semibold text-muted">{label}</span>
      <span className={`tnum text-[22px] font-bold leading-[1.1] tracking-tight sm:text-[26px] ${tone === "bad" ? "text-danger" : tone === "good" ? "text-brand" : ""}`}>{value}</span>
      {sub ? <span className="text-[12px] text-muted sm:text-[13px]">{sub}</span> : null}
      {children}
    </div>
  );
}

/** "Up 12% on the period before" */
export function Delta({ cur, prev }: { cur: number; prev: number }) {
  if (!prev) return <span className="text-[12px] text-muted">No earlier period to compare</span>;
  const pct = ((cur - prev) / prev) * 100;
  const up = pct >= 0;
  return <span className={`text-[12px] font-semibold ${up ? "text-brand" : "text-danger"}`}>{up ? "Up" : "Down"} {Math.abs(Math.round(pct))}% on the period before</span>;
}

type Bar = { label: string; a: number; b?: number };
/** Simple bars, one or two per label. Pure CSS so it is instant on a phone. */
export function Bars({ data, colorA = "#1F5D3A", colorB = "#D9A441", legend, height = 150 }: { data: Bar[]; colorA?: string; colorB?: string; legend?: [string, string?]; height?: number }) {
  const max = Math.max(1, ...data.flatMap((d) => [Math.abs(d.a), Math.abs(d.b ?? 0)]));
  return (
    <div>
      {legend ? (
        <div className="mb-2 flex gap-4 text-[12px] text-muted">
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: colorA }} />{legend[0]}</span>
          {legend[1] ? <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: colorB }} />{legend[1]}</span> : null}
        </div>
      ) : null}
      <div className="flex items-end gap-1.5 sm:gap-2" style={{ height }}>
        {data.map((d) => (
          <div key={d.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${d.label}: ${inr(d.a)}${d.b !== undefined ? ` / ${inr(d.b)}` : ""}`}>
            <div className="flex w-full flex-1 items-end justify-center gap-0.5">
              <div className="w-full max-w-[26px] rounded-t-md" style={{ height: `${Math.max(2, (Math.abs(d.a) / max) * 100)}%`, background: d.a < 0 ? "#B42318" : colorA }} />
              {d.b !== undefined ? <div className="w-full max-w-[26px] rounded-t-md" style={{ height: `${Math.max(2, (Math.abs(d.b) / max) * 100)}%`, background: colorB }} /> : null}
            </div>
            <span className="whitespace-nowrap text-[10px] text-muted sm:text-[11px]">{d.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A labelled horizontal bar list: top customers, expense categories and so on. */
export function BarList({ rows, color = "#1F5D3A", format = inr }: { rows: { label: string; value: number; sub?: string; href?: string }[]; color?: string; format?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="flex flex-col gap-3">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="flex justify-between gap-3">
            <span className="min-w-0 truncate font-medium">{r.href ? <a href={r.href} className="text-ink no-underline">{r.label}</a> : r.label}</span>
            <span className="tnum shrink-0 font-semibold">{format(r.value)}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-[#EEEBE3]"><div className="h-1.5 rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: color }} /></div>
          {r.sub ? <div className="mt-0.5 text-[12px] text-muted">{r.sub}</div> : null}
        </div>
      ))}
    </div>
  );
}
