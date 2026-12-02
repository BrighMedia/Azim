"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Btn, Icon } from "./ui";
import { dmy, inr, num, r2 } from "@/lib/format";
import { saveRates } from "@/app/actions/stock";

export type RateRow = { id: number; name: string; unit: string; sale_price: number; purchase_price: number; price_updated_at: string | null; stock: number; sold60: number };

/** Change many prices at once: type new rates, or add ₹ / % to every item shown, then save. History is kept. */
export default function RateList({ rows }: { rows: RateRow[] }) {
  const router = useRouter();
  const [all, setAll] = useState(false);
  const [q, setQ] = useState("");
  const [sale, setSale] = useState<Record<number, string>>({});
  const [cost, setCost] = useState<Record<number, string>>({});
  const [bulk, setBulk] = useState("");
  const [bulkKind, setBulkKind] = useState<"rs" | "pct">("rs");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const list = useMemo(() => rows.filter((r) => (all || r.sold60 > 0 || r.stock > 0.0005) && r.name.toLowerCase().includes(q.trim().toLowerCase())), [rows, all, q]);
  const changed = rows.filter((r) => (sale[r.id] !== undefined && Number(sale[r.id]) !== Number(r.sale_price)) || (cost[r.id] !== undefined && Number(cost[r.id]) !== Number(r.purchase_price)));

  function applyBulk() {
    const v = Number(bulk);
    if (!v) return;
    const next = { ...sale };
    for (const r of list) {
      const base = Number(next[r.id] ?? r.sale_price) || 0;
      if (!base) continue;
      next[r.id] = String(r2(bulkKind === "rs" ? base + v : base * (1 + v / 100)));
    }
    setSale(next);
  }
  async function save() {
    setBusy(true); setMsg(null);
    const res = await saveRates(changed.map((r) => ({ id: r.id, sale: sale[r.id] ?? String(r.sale_price), cost: cost[r.id] })), note);
    setBusy(false);
    if (!res.ok) { setMsg({ ok: false, text: res.error }); return; }
    setMsg({ ok: true, text: `Saved new rates for ${res.changed} item${res.changed === 1 ? "" : "s"}. New bills use them from now on.` });
    setSale({}); setCost({}); router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="card-shadow flex flex-col gap-3 rounded-[18px] border border-line bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex h-12 min-w-[200px] flex-[1_1_240px] items-center gap-2 rounded-xl border border-[#D8DEE8] px-3.5 text-muted focus-within:border-brand">
            <Icon name="search" size={17} /><span className="sr-only">Filter items</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter, e.g. rice or fortune" className="min-w-0 flex-1 border-0 bg-transparent text-[15px] text-ink outline-none" />
          </label>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col text-[12px] font-semibold text-[#475569]">Change all shown by
              <span className="mt-1 flex gap-1.5">
                <input inputMode="decimal" value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder="50 or -20" className="h-12 w-28 rounded-xl border border-[#D8DEE8] px-3 text-right text-[15px] text-ink outline-none focus:border-brand" />
                <select value={bulkKind} onChange={(e) => setBulkKind(e.target.value as "rs" | "pct")} aria-label="Rupees or percent" className="h-12 rounded-xl border border-[#D8DEE8] bg-white px-2 text-[14px] text-ink">
                  <option value="rs">₹ per unit</option><option value="pct">%</option>
                </select>
              </span>
            </label>
            <Btn type="button" variant="outline" onClick={applyBulk} className="min-h-12">Apply</Btn>
          </div>
        </div>
        <label className="flex items-center gap-2 text-[14px] text-[#334155]"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="size-4 accent-[#1D5FB0]" />Show every item (not just those sold in the last 60 days or in stock)</label>
      </div>

      <div className="card-shadow overflow-x-auto rounded-[18px] border border-line bg-white">
        <div className="min-w-[720px]">
          <div className="grid grid-cols-[minmax(0,1fr)_110px_130px_110px_130px] gap-3 border-b border-line px-4 py-3 text-[12px] font-semibold text-muted">
            <span>Item</span><span className="text-right">Sale rate now</span><span className="text-right">New sale rate</span><span className="text-right">Cost now</span><span className="text-right">New cost</span>
          </div>
          {list.map((r) => {
            const ns = sale[r.id], nc = cost[r.id];
            const diff = ns !== undefined && ns !== "" ? r2(Number(ns) - Number(r.sale_price)) : 0;
            return (
              <div key={r.id} className="grid grid-cols-[minmax(0,1fr)_110px_130px_110px_130px] items-center gap-3 border-b border-[#F1F4F9] px-4 py-2.5">
                <span className="flex min-w-0 flex-col"><span className="truncate text-[15px] font-semibold">{r.name}</span><span className="text-[12px] text-muted">per {r.unit} · {num(r.stock)} in stock{r.sold60 ? ` · ${r.sold60} sales in 60 days` : ""}{r.price_updated_at ? ` · changed ${dmy(r.price_updated_at)}` : ""}</span></span>
                <span className="tnum text-right text-[14px] text-[#475569]">{r.sale_price ? inr(r.sale_price) : "—"}</span>
                <span className="flex flex-col items-end">
                  <input inputMode="decimal" aria-label={`New sale rate for ${r.name}`} value={ns ?? ""} placeholder={r.sale_price ? String(r.sale_price) : "Add"} onChange={(e) => setSale((m) => ({ ...m, [r.id]: e.target.value }))}
                    className={`h-11 w-full rounded-[10px] border px-2.5 text-right text-[15px] font-semibold text-ink outline-none focus:border-brand ${ns !== undefined && ns !== "" ? "border-brand bg-brand-soft" : "border-[#D8DEE8]"}`} />
                  {diff ? <span className={`text-[11px] font-semibold ${diff > 0 ? "text-ok" : "text-danger"}`}>{diff > 0 ? "+" : ""}{inr(diff)}</span> : null}
                </span>
                <span className="tnum text-right text-[14px] text-[#475569]">{r.purchase_price ? inr(r.purchase_price) : "—"}</span>
                <input inputMode="decimal" aria-label={`New cost for ${r.name}`} value={nc ?? ""} placeholder={r.purchase_price ? String(r.purchase_price) : "Add"} onChange={(e) => setCost((m) => ({ ...m, [r.id]: e.target.value }))}
                  className={`h-11 w-full rounded-[10px] border px-2.5 text-right text-[15px] text-ink outline-none focus:border-brand ${nc !== undefined && nc !== "" ? "border-brand bg-brand-soft" : "border-[#D8DEE8]"}`} />
              </div>
            );
          })}
          {list.length === 0 ? <div className="px-4 py-10 text-center text-muted">No items match.</div> : null}
        </div>
      </div>

      <div className="card-shadow sticky bottom-[76px] flex flex-wrap items-center gap-3 rounded-[18px] border border-line bg-white p-4 md:bottom-4">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note, e.g. Rates from 2 Dec" aria-label="Note for this rate change" className="h-12 min-w-[180px] flex-[1_1_220px] rounded-xl border border-[#D8DEE8] px-3 text-[15px] outline-none focus:border-brand" />
        <span className="text-[14px] text-muted">{changed.length} item{changed.length === 1 ? "" : "s"} changed</span>
        <Btn type="button" variant="money" disabled={busy || !changed.length} onClick={save} className="min-h-12">{busy ? "Saving…" : "Save new rates"}</Btn>
        {msg ? <div role="status" className={`w-full rounded-xl px-3 py-2 text-[13px] font-medium ${msg.ok ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger"}`}>{msg.text}</div> : null}
      </div>
    </div>
  );
}
