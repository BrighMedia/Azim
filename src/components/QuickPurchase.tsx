"use client";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Combo, { type ComboOption } from "./Combo";
import { Btn, Card, inputCls, labelCls, Notice } from "./ui";
import { saveBill } from "@/app/actions/billing";
import { computeTotals, type PayMode } from "@/lib/billing";
import { inr, inr2, num, r2 } from "@/lib/format";
import type { ItemOpt, PartyOpt } from "./BillForm";

type Line = { key: number; itemId: number | null; search: string; qty: string; rate: string };
type Recent = { id: number; name: string };

/** One-screen purchase entry: who, what, how much, paid or not. Updates stock and each item's cost. */
export default function QuickPurchase({ items, parties, rates, costs, recent, today }: {
  items: ItemOpt[]; parties: PartyOpt[]; rates: Record<string, number>; costs: Record<number, number>; recent: Recent[]; today: string;
}) {
  const router = useRouter();
  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const nextKey = useRef(10);
  const qtyRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const blank = (): Line => ({ key: nextKey.current++, itemId: null, search: "", qty: "", rate: "" });

  const [partyId, setPartyId] = useState<number | null>(null);
  const [partyText, setPartyText] = useState("");
  const [date, setDate] = useState(today);
  const [lines, setLines] = useState<Line[]>([blank()]);
  const [pay, setPay] = useState<"full" | "later" | "part">("full");
  const [part, setPart] = useState("");
  const [mode, setMode] = useState<PayMode>("cash");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const filled = lines.filter((l) => l.itemId && Number(l.qty) > 0);
  const { total } = computeTotals(filled.map((l) => ({ qty: Number(l.qty), rate: Number(l.rate) || 0 })), 0);
  const paid = pay === "full" ? total : pay === "later" ? 0 : Math.min(Math.max(Number(part) || 0, 0), total);

  const partyOptions: ComboOption[] = useMemo(() => parties.map((p) => ({ id: p.id, label: p.name, hint: p.balance < -0.5 ? `You owe ${inr(-p.balance)}` : undefined })), [parties]);
  const itemOptions: ComboOption[] = useMemo(() => items.map((i) => ({ id: i.id, label: i.name, hint: `Stock ${num(i.stock)} ${i.unit}`, tone: i.stock < 0 ? "danger" : undefined })), [items]);
  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  function rateFor(itemId: number, pid: number | null) {
    return (pid ? rates[`${pid}:${itemId}`] : undefined) ?? costs[itemId] ?? itemById.get(itemId)?.purchasePrice ?? 0;
  }
  function pickParty(id: number, name: string) {
    setPartyId(id); setPartyText(name);
    setLines((ls) => ls.map((l) => (l.itemId && !l.rate ? { ...l, rate: String(rateFor(l.itemId, id) || "") } : l)));
  }
  function pickItem(key: number, o: ComboOption) {
    update(key, { itemId: o.id, search: o.label, rate: String(rateFor(o.id, partyId) || "") });
    setTimeout(() => qtyRefs.current[key]?.focus(), 0);
  }

  async function save() {
    setErr("");
    if (!partyId) return setErr("Choose who you bought from.");
    if (!filled.length) return setErr("Add at least one item with a quantity.");
    setBusy(true);
    const res = await saveBill({
      kind: "purchase", date, partyId, lines: filled.map((l) => ({ itemId: l.itemId!, qty: Number(l.qty), rate: Number(l.rate) || 0 })),
      extraCharge: 0, extraName: "", received: paid, mode, note: "",
    });
    if (!res.ok) { setErr(res.error); setBusy(false); return; }
    router.push(`/purchases/quick?saved=${res.id}`);
  }

  const big = "min-h-14 flex-1 cursor-pointer rounded-xl border-2 px-3 text-[15px] font-semibold";
  return (
    <div className="flex max-w-[720px] flex-col gap-4 pb-28 md:pb-4">
      <Card>
        <h2 className="mb-3 text-[17px] font-semibold">1. Who did you buy from?</h2>
        <Combo big ariaLabel="Supplier" options={partyOptions} value={partyText} placeholder="Type the supplier's name"
          onChange={(t) => { setPartyText(t); setPartyId(null); }} onPick={(o) => pickParty(o.id, o.label)} />
        {recent.length ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {recent.map((r) => (
              <button key={r.id} type="button" onClick={() => pickParty(r.id, r.name)}
                className={`min-h-11 cursor-pointer rounded-full border px-4 text-[14px] font-semibold ${partyId === r.id ? "border-brand bg-brand text-white" : "border-[#D8DEE8] bg-white text-ink"}`}>{r.name}</button>
            ))}
          </div>
        ) : null}
        <label className="mt-4 block"><span className={labelCls}>Date</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} max-w-[200px]`} /></label>
      </Card>

      <Card>
        <h2 className="mb-3 text-[17px] font-semibold">2. What did you buy?</h2>
        <div className="flex flex-col gap-4">
          {lines.map((l, idx) => {
            const it = l.itemId ? itemById.get(l.itemId) : undefined;
            const amt = r2((Number(l.qty) || 0) * (Number(l.rate) || 0));
            return (
              <div key={l.key} className="rounded-xl border border-[#EEF2F7] bg-[#FBFAF7] p-3">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <Combo ariaLabel={`Item ${idx + 1}`} options={itemOptions} value={l.search} placeholder="Type the item name"
                      onChange={(t) => update(l.key, { search: t, itemId: null })} onPick={(o) => pickItem(l.key, o)} />
                  </div>
                  {lines.length > 1 ? <button type="button" aria-label={`Remove item ${idx + 1}`} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="size-11 cursor-pointer rounded-lg border-0 bg-transparent text-[20px] text-muted">×</button> : null}
                </div>
                <div className="mt-2.5 flex items-end gap-2.5">
                  <label className="flex-1"><span className={labelCls}>Qty{it ? ` (${it.unit})` : ""}</span>
                    <input ref={(el) => { qtyRefs.current[l.key] = el; }} inputMode="decimal" value={l.qty} onChange={(e) => update(l.key, { qty: e.target.value })} className={`${inputCls} h-12 text-right text-[16px] font-semibold`} /></label>
                  <label className="flex-1"><span className={labelCls}>Cost per {it?.unit ?? "unit"}</span>
                    <input inputMode="decimal" value={l.rate} onChange={(e) => update(l.key, { rate: e.target.value })} className={`${inputCls} h-12 text-right text-[16px] font-semibold`} /></label>
                  <div className="w-28 pb-3 text-right"><div className="text-[12px] text-muted">Amount</div><div className="tnum font-bold">{amt ? inr2(amt) : ""}</div></div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-3"><Btn type="button" variant="outline" onClick={() => setLines((ls) => [...ls, blank()])}>Add another item</Btn></div>
      </Card>

      <Card>
        <h2 className="mb-3 text-[17px] font-semibold">3. Did you pay?</h2>
        <div className="flex gap-2">
          {([["full", "Paid in full"], ["later", "Pay later"], ["part", "Part paid"]] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={pay === k} onClick={() => setPay(k)} className={`${big} ${pay === k ? "border-brand bg-brand-soft text-brand-dark" : "border-[#E0DBD0] bg-white text-ink"}`}>{label}</button>
          ))}
        </div>
        {pay === "part" ? <label className="mt-3 block"><span className={labelCls}>How much did you pay now?</span><input inputMode="decimal" value={part} onChange={(e) => setPart(e.target.value)} className={`${inputCls} h-12 max-w-[220px] text-right text-[16px] font-semibold`} /></label> : null}
        {pay !== "later" ? (
          <div role="group" aria-label="Paid by" className="mt-3 flex w-fit gap-0.5 rounded-xl bg-[#E9EEF5] p-1">
            {(["cash", "upi", "cheque"] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`min-h-11 cursor-pointer rounded-[9px] border-0 px-5 capitalize ${mode === m ? "bg-brand font-semibold text-white" : "bg-transparent font-medium text-[#475569]"}`}>{m === "upi" ? "UPI" : m}</button>
            ))}
          </div>
        ) : null}
      </Card>

      {err ? <Notice tone="danger">{err}</Notice> : null}
      <div className="no-print fixed inset-x-0 bottom-16 z-20 flex items-center gap-3 border-t border-line bg-white px-4 py-2.5 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] md:static md:border-0 md:bg-transparent md:p-0 md:shadow-none">
        <div><div className="text-[12px] text-muted">Total</div><div className="tnum text-[22px] font-bold leading-tight">{inr(total)}</div>{pay !== "full" && total > 0 ? <div className="text-[12px] text-muted">owe {inr(total - paid)}</div> : null}</div>
        <Btn type="button" disabled={busy} onClick={save} className="ml-auto min-h-14 flex-1 text-[16px] md:max-w-[320px] md:flex-none">{busy ? "Saving..." : "Save purchase"}</Btn>
      </div>
    </div>
  );
}
