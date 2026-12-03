"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "./ui";
import { useQuickView } from "./QuickView";
import type { ShopInfo, ReceiptData } from "@/lib/billing";
import { dmy, inr, inr2 } from "@/lib/format";
import { printDoc } from "@/lib/directPrint";

type T = {
  id: number; kind: string; number: string | null; txn_date: string; time: string | null; amount: number; paid: number; balance: number;
  due: number | null; effect: number; run: number; note: string | null; mode: string | null; legacy: boolean;
};
const NAME: Record<string, string> = { sale: "Sale", payment_in: "Payment-In", payment_out: "Payment-Out", purchase: "Purchase", sale_return: "Sale return", purchase_return: "Purchase return", opening_balance: "Opening balance" };
const BOX: Record<string, string> = { sale: "bg-brand-soft text-brand", payment_in: "bg-ok-soft text-money", payment_out: "bg-buy-soft text-buy", purchase: "bg-buy-soft text-buy", sale_return: "bg-plum-soft text-plum", purchase_return: "bg-plum-soft text-plum", opening_balance: "bg-[#EEF2F7] text-[#475569]" };
const ICON: Record<string, string> = { sale: "receipt", payment_in: "cash", payment_out: "cash", purchase: "bag", sale_return: "refresh", purchase_return: "refresh", opening_balance: "clock" };
const BASE: Record<string, string> = { sale: "/sales", sale_return: "/sales", purchase: "/purchases", purchase_return: "/purchases" };
const shortDate = (d: string) => { const [y, m, day] = d.split("-"); return `${day} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m) - 1]}, ${y.slice(2)}`; };

/**
 * A party's transactions as cards, like Vyapar's party screen: search, filter, and on every card its own Print and Share.
 * Sales print the estimate; payments print a payment receipt with the balance after it.
 */
export default function PartyTxns({ partyId, party, phone, shop, owner }: { partyId: number; party: string; phone: string | null; shop: ShopInfo; owner: boolean }) {
  const qv = useQuickView();
  const [q, setQ] = useState("");
  const [type, setType] = useState<"all" | "sales" | "payments" | "purchases">("all");
  const [rows, setRows] = useState<T[]>([]);
  const [n, setN] = useState(0);
  const [loading, setLoading] = useState(true);
  const [menu, setMenu] = useState<number | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const reqId = useRef(0);

  const load = useCallback(async (offset: number) => {
    const my = ++reqId.current;
    setLoading(true);
    const r = await fetch(`/api/party/${partyId}/txns?offset=${offset}&type=${type}&q=${encodeURIComponent(q.trim())}`, { credentials: "same-origin", cache: "no-store" });
    if (my !== reqId.current) return;
    const d = r.ok ? ((await r.json()) as { rows: T[]; n: number }) : { rows: [], n: 0 };
    setRows((cur) => (offset ? [...cur, ...d.rows] : d.rows));
    setN(d.n);
    setLoading(false);
  }, [partyId, type, q]);

  useEffect(() => { const t = setTimeout(() => load(0), q ? 250 : 0); return () => clearTimeout(t); }, [load, q]);
  useEffect(() => { if (menu === null) return; const c = () => setMenu(null); document.addEventListener("click", c); return () => document.removeEventListener("click", c); }, [menu]);

  const digits = (phone ?? "").replace(/\D/g, "").slice(-10);
  const wa = (text: string) => window.open(`https://wa.me/${digits ? `91${digits}` : ""}?text=${encodeURIComponent(text)}`, "_blank", "noopener");

  async function receipt(t: T): Promise<ReceiptData | null> {
    const r = await fetch(`/api/quick/bill/${t.id}`, { credentials: "same-origin", cache: "no-store" });
    if (!r.ok) return null;
    return ((await r.json()) as { r: ReceiptData }).r;
  }
  async function print(t: T, fmt: "80" | "a4" = "80") {
    setBusy(t.id);
    try {
      if (t.kind === "payment_in" || t.kind === "payment_out") {
        await printDoc({ kind: "payment", p: { shop, party, kind: t.kind, number: t.number, date: t.txn_date, amount: t.amount, mode: t.mode, note: t.note, balanceAfter: t.run } }, fmt === "a4" ? "a4" : undefined);
      } else if (BASE[t.kind]) {
        const r = await receipt(t);
        if (r) await printDoc({ kind: "receipt", r }, fmt === "a4" ? "a4" : undefined);
      }
    } finally { setBusy(null); }
  }
  async function share(t: T) {
    if (t.kind === "payment_in" || t.kind === "payment_out") {
      wa([`${shop.name}`, `${t.kind === "payment_in" ? "Payment received" : "Payment made"}: ₹${inr2(t.amount).replace("₹", "")}${t.mode ? ` (${t.mode.toUpperCase()})` : ""} on ${dmy(t.txn_date)}${t.number ? `, receipt ${t.number}` : ""}.`,
        t.run > 0.5 ? `Balance still due: ₹${inr2(t.run).replace("₹", "")}` : "No balance due.", "Thank you."].join("\n"));
      return;
    }
    setBusy(t.id);
    const r = await receipt(t);
    setBusy(null);
    if (!r) return;
    const lines = r.lines.map((l) => `• ${l.name}: ${l.qty} ${l.unit} × ${l.rate} = ₹${inr2(l.amount).replace("₹", "")}`);
    wa([`*${shop.name}*`, `${r.title} ${r.number} · ${dmy(r.date)}`, `Party: ${party}`, "", ...lines,
      r.extraCharge ? `${r.extraName || "Extra"}: ₹${inr2(r.extraCharge).replace("₹", "")}` : "", `*Total: ₹${inr2(r.total).replace("₹", "")}*`,
      t.due && t.due > 0.5 ? `Still unpaid: ₹${inr2(t.due).replace("₹", "")}` : "Paid", r.prevBalance ? `Total outstanding: ₹${inr2(t.run).replace("₹", "")}` : "", "", r.shop.footer ?? "Thank you."].filter((x, i, a) => !(x === "" && a[i - 1] === "")).join("\n"));
  }
  const open = (t: T) => {
    if (BASE[t.kind] && qv) qv.open({ kind: "bill", id: t.id, href: `${BASE[t.kind]}/${t.id}`, summary: { title: `${NAME[t.kind]} ${t.number ?? ""}`, sub: `${party} · ${dmy(t.txn_date)}`, amount: inr(t.amount) } });
  };

  const chips: { id: typeof type; label: string }[] = [{ id: "all", label: "All" }, { id: "sales", label: "Sales" }, { id: "payments", label: "Payments" }, ...(owner ? [{ id: "purchases" as const, label: "Purchases" }] : [])];

  return (
    <div className="flex flex-col gap-3">
      <label className="flex h-12 items-center gap-2 rounded-xl border border-[#D8DEE8] bg-white px-3.5 text-muted focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20">
        <Icon name="search" size={17} /><span className="sr-only">Search transactions</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search transactions (number, amount, note)" className="min-w-0 flex-1 border-0 bg-transparent text-[15px] text-ink outline-none" />
      </label>
      <div className="flex flex-wrap items-center gap-1.5">
        {chips.map((c) => (
          <button key={c.id} type="button" onClick={() => setType(c.id)} className={`min-h-9 cursor-pointer rounded-full border px-3.5 text-[13px] font-semibold ${type === c.id ? "border-brand bg-brand text-white" : "border-line bg-white text-[#475569]"}`}>{c.label}</button>
        ))}
        <span className="ml-auto text-[12px] text-muted">{n} transaction{n === 1 ? "" : "s"}</span>
      </div>

      {rows.map((t) => {
        const isPay = t.kind === "payment_in" || t.kind === "payment_out";
        const printable = isPay || !!BASE[t.kind];
        const unpaid = t.kind === "sale" && t.due !== null && t.due > 0.5;
        const label = t.note?.startsWith("Balance set from owner sheet") ? "Balance correction" : NAME[t.kind] ?? t.kind;
        return (
          <div key={t.id} className="card-shadow relative rounded-2xl border border-line bg-white p-3.5">
            <div className="flex items-start gap-3">
              <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${BOX[t.kind] ?? BOX.opening_balance}`}><Icon name={ICON[t.kind] ?? "clock"} size={18} /></span>
              <button type="button" onClick={() => open(t)} disabled={!BASE[t.kind]} className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left disabled:cursor-default">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-[15px] font-bold text-ink">{label}</span>
                  <span className="text-[12px] text-muted">{t.number ? `#${t.number}` : ""}</span>
                </div>
                <div className="text-[12px] text-muted">{shortDate(t.txn_date)}{t.time ? ` · ${t.time}` : ""}{t.mode && isPay ? ` · ${t.mode.toUpperCase()}` : ""}</div>
              </button>
            </div>
            <div className="mt-3 flex items-end gap-3">
              <div className="flex-1"><div className="text-[12px] text-muted">{isPay ? (t.kind === "payment_in" ? "Received" : "Paid") : "Total"}</div><div className={`tnum text-[17px] font-extrabold ${t.kind === "payment_in" ? "text-ok" : "text-ink"}`}>{inr2(t.amount)}</div></div>
              <div className="flex-1">
                {t.kind === "sale" ? (<><div className="text-[12px] text-muted">{unpaid ? "Balance" : "Status"}</div><div className={`tnum text-[15px] font-bold ${unpaid ? "text-danger" : "text-ok"}`}>{unpaid ? inr2(t.due!) : "Paid"}</div></>)
                  : (<><div className="text-[12px] text-muted">Balance after</div><div className={`tnum text-[15px] font-bold ${t.run > 0.5 ? "text-danger" : "text-ink"}`}>{inr2(Math.abs(t.run))}{t.run < -0.5 ? " (you owe)" : ""}</div></>)}
              </div>
              <div className="flex items-center gap-1">
                {printable ? <button type="button" aria-label={`Print ${label} ${t.number ?? ""}`} title="Print" disabled={busy === t.id} onClick={() => print(t)} className="flex size-11 cursor-pointer items-center justify-center rounded-xl border border-line bg-white text-brand hover:bg-brand-soft disabled:opacity-50"><Icon name="printer" size={19} /></button> : null}
                {printable ? <button type="button" aria-label={`Share ${label} ${t.number ?? ""} on WhatsApp`} title="Share on WhatsApp" disabled={busy === t.id} onClick={() => share(t)} className="flex size-11 cursor-pointer items-center justify-center rounded-xl border border-line bg-white text-ok hover:bg-ok-soft disabled:opacity-50"><Icon name="chat" size={19} /></button> : null}
                <button type="button" aria-label="More" onClick={(e) => { e.stopPropagation(); setMenu(menu === t.id ? null : t.id); }} className="flex size-11 cursor-pointer items-center justify-center rounded-xl border-0 bg-transparent text-[22px] leading-none text-muted hover:bg-[#F1F4F9]">⋮</button>
              </div>
            </div>
            {menu === t.id ? (
              <div className="absolute right-3 top-[calc(100%-8px)] z-20 flex w-52 flex-col rounded-xl border border-line bg-white p-1.5 shadow-lg" onClick={(e) => e.stopPropagation()}>
                {BASE[t.kind] ? <button type="button" onClick={() => { setMenu(null); open(t); }} className="min-h-11 cursor-pointer rounded-lg border-0 bg-transparent px-3 text-left text-[14px] font-medium hover:bg-[#F1F4F9]">Open details</button> : null}
                {printable ? <button type="button" onClick={() => { setMenu(null); void print(t, "a4"); }} className="min-h-11 cursor-pointer rounded-lg border-0 bg-transparent px-3 text-left text-[14px] font-medium hover:bg-[#F1F4F9]">Print A4</button> : null}
                {BASE[t.kind] ? <Link href={`${BASE[t.kind]}/${t.id}/edit`} className="flex min-h-11 items-center rounded-lg px-3 text-[14px] font-medium text-ink no-underline hover:bg-[#F1F4F9]">Edit</Link> : null}
                {t.kind === "sale" ? <Link href={`/sales/new?from=${t.id}`} className="flex min-h-11 items-center rounded-lg px-3 text-[14px] font-medium text-ink no-underline hover:bg-[#F1F4F9]">Duplicate</Link> : null}
                {t.note ? <div className="px-3 py-2 text-[12px] text-muted">{t.note}</div> : null}
              </div>
            ) : null}
          </div>
        );
      })}
      {loading ? <div className="animate-pulse space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-28 rounded-2xl bg-[#EEF2F7]" />)}</div> : null}
      {!loading && rows.length === 0 ? <div className="rounded-2xl border border-dashed border-[#D8DEE8] py-10 text-center text-muted">No transactions{q ? ` match “${q}”` : ""}.</div> : null}
      {!loading && rows.length < n ? <button type="button" onClick={() => load(rows.length)} className="min-h-12 cursor-pointer rounded-xl border border-line bg-white text-[14px] font-semibold text-brand">Show more ({n - rows.length} older)</button> : null}
    </div>
  );
}
