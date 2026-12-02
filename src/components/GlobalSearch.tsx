"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuickView } from "./QuickView";
import { Icon } from "./ui";
import { dmy, inr, num } from "@/lib/format";

type Res = {
  parties: { id: number; name: string; phone: string | null; balance: number }[];
  items: { id: number; name: string; unit: string; stock: number }[];
  bills: { id: number; kind: string; number: string | null; party: string | null; total: number; txn_date: string; status: string }[];
};
type Hit = { key: string; group: string; title: string; sub: string; right: string; tone: string; run: () => void };

const BILL_BASE: Record<string, string> = { sale: "/sales", purchase: "/purchases", purchase_order: "/purchases", sale_return: "/sales", purchase_return: "/purchases" };
const BILL_NAME: Record<string, string> = { sale: "Estimate", purchase: "Purchase", purchase_order: "Order", sale_return: "Sale return", purchase_return: "Purchase return" };

/** Search everywhere. Ctrl K (or Cmd K) jumps here from any screen; results open in the side panel. */
export default function GlobalSearch({ phone = false }: { phone?: boolean }) {
  const qv = useQuickView();
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Res | null>(null);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const [sheet, setSheet] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (phone) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); input.current?.focus(); setOpen(true); }
    };
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", close);
    return () => { window.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", close); };
  }, [phone]);

  useEffect(() => {
    const t = q.trim();
    if (!t) { setRes(null); return; }
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(t)}`, { signal: ctl.signal, credentials: "same-origin" })
        .then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) { setRes(d); setHi(0); } }).catch(() => {});
    }, 140);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [q]);

  const hits: Hit[] = useMemo(() => {
    if (!res || !qv) return [];
    const done = () => { setOpen(false); setSheet(false); setQ(""); };
    return [
      ...res.parties.map((p) => ({
        key: `p${p.id}`, group: "Parties", title: p.name, sub: p.phone ?? "No phone",
        right: p.balance > 0.5 ? inr(p.balance) : p.balance < -0.5 ? `You owe ${inr(-p.balance)}` : "₹0", tone: p.balance > 0.5 ? "text-danger" : "text-muted",
        run: () => { done(); qv.open({ kind: "party", id: p.id, href: `/parties/${p.id}`, summary: { title: p.name, sub: p.phone ?? "No phone number", amount: inr(Math.abs(p.balance)), amountTone: p.balance > 0.5 ? "due" : "" } }); },
      })),
      ...res.bills.map((b) => ({
        key: `b${b.id}`, group: "Bills", title: `${BILL_NAME[b.kind] ?? "Bill"} ${b.number ?? b.id}`, sub: `${b.party ?? "Cash sale"} · ${dmy(b.txn_date)}${b.status === "cancelled" ? " · cancelled" : ""}`,
        right: inr(b.total), tone: "text-ink",
        run: () => { done(); qv.open({ kind: "bill", id: b.id, href: `${BILL_BASE[b.kind] ?? "/sales"}/${b.id}`, summary: { title: `${BILL_NAME[b.kind] ?? "Bill"} ${b.number ?? b.id}`, sub: `${b.party ?? "Cash sale"} · ${dmy(b.txn_date)}`, amount: inr(b.total) } }); },
      })),
      ...res.items.map((i) => ({
        key: `i${i.id}`, group: "Items", title: i.name, sub: "Item", right: `${num(i.stock)} ${i.unit}`, tone: i.stock < 0 ? "text-danger" : "text-muted",
        run: () => { done(); qv.open({ kind: "item", id: i.id, href: `/items/${i.id}`, summary: { title: i.name, amount: `${num(i.stock)} ${i.unit}`, amountTone: i.stock < 0 ? "due" : "" } }); },
      })),
    ];
  }, [res, qv]);

  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, hits.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
    else if (e.key === "Enter" && hits[hi]) { e.preventDefault(); hits[hi].run(); }
    else if (e.key === "Escape") { setOpen(false); setSheet(false); }
  };

  const list = (
    <div className="max-h-[70vh] overflow-y-auto py-1">
      {q.trim() && res && hits.length === 0 ? <div className="px-4 py-6 text-center text-muted">Nothing found for “{q.trim()}”.</div> : null}
      {!q.trim() ? <div className="px-4 py-5 text-[13px] text-muted">Type a party name, phone number, estimate number, amount or item.</div> : null}
      {hits.map((h, i) => (
        <div key={h.key}>
          {i === 0 || hits[i - 1].group !== h.group ? <div className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{h.group}</div> : null}
          <button type="button" onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); h.run(); }}
            className={`flex min-h-12 w-full cursor-pointer items-center gap-3 border-0 px-4 py-2 text-left ${i === hi ? "bg-brand-soft" : "bg-transparent"}`}>
            <span className="flex min-w-0 flex-1 flex-col"><span className="truncate font-semibold text-ink">{h.title}</span><span className="truncate text-[12px] text-muted">{h.sub}</span></span>
            <span className={`tnum shrink-0 font-semibold ${h.tone}`}>{h.right}</span>
          </button>
        </div>
      ))}
    </div>
  );

  if (phone) {
    return (
      <>
        <button type="button" aria-label="Search" onClick={() => { setSheet(true); setTimeout(() => input.current?.focus(), 30); }} className="flex size-11 cursor-pointer items-center justify-center rounded-xl border-0 bg-transparent text-white"><Icon name="search" size={21} /></button>
        {sheet ? (
          <div className="fixed inset-0 z-[70] flex flex-col bg-white">
            <div className="flex items-center gap-2 border-b border-line px-3 py-2">
              <Icon name="search" />
              <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={keys} placeholder="Search party, estimate, item" aria-label="Search everywhere" className="h-12 min-w-0 flex-1 border-0 text-[16px] outline-none" />
              <button type="button" aria-label="Close search" onClick={() => { setSheet(false); setQ(""); }} className="flex size-11 cursor-pointer items-center justify-center rounded-xl border-0 bg-[#F1F4F9]"><Icon name="x" /></button>
            </div>
            {list}
          </div>
        ) : null}
      </>
    );
  }

  return (
    <div ref={box} className="relative w-full max-w-[440px]">
      <label className="flex h-11 items-center gap-2 rounded-xl bg-[#F1F4F9] px-3.5 text-muted focus-within:bg-white focus-within:ring-2 focus-within:ring-brand/25">
        <Icon name="search" size={17} />
        <span className="sr-only">Search everywhere</span>
        <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={keys}
          placeholder="Search party, estimate, item…" className="min-w-0 flex-1 border-0 bg-transparent text-[14px] text-ink outline-none" />
        <kbd className="hidden rounded-md border border-line bg-white px-1.5 text-[11px] font-semibold text-muted lg:inline">Ctrl K</kbd>
      </label>
      {open ? <div className="absolute left-0 right-0 top-12 z-40 overflow-hidden rounded-2xl border border-line bg-white shadow-[0_18px_44px_rgba(15,23,42,0.16)]">{list}</div> : null}
    </div>
  );
}
