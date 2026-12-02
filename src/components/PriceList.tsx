"use client";
import { useMemo, useState } from "react";
import { Btn, Icon } from "./ui";
import type { ShopInfo } from "@/lib/billing";
import { dmy, inr, plain2 } from "@/lib/format";
import { printHtml } from "@/lib/printdoc";

export type PriceItem = { id: number; name: string; unit: string; sale_price: number; stock: number; selling: boolean };
export type PriceParty = { id: number; name: string; phone: string; last_sale: string | null };

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

/** Today's price list: choose items, print a clean A4 sheet, or send it to customers one tap each on WhatsApp. */
export default function PriceList({ items, parties, shop, today }: { items: PriceItem[]; parties: PriceParty[]; shop: ShopInfo; today: string }) {
  const [picked, setPicked] = useState<Set<number>>(() => new Set(items.filter((i) => i.selling || i.stock > 0.0005).map((i) => i.id)));
  const [note, setNote] = useState("Rates are per unit and may change. Call us to order.");
  const [sent, setSent] = useState<Set<number>>(new Set());
  const chosen = items.filter((i) => picked.has(i.id));
  const toggle = (id: number) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const text = useMemo(() => [
    `*${shop.name} – Price list*`, dmy(today), "",
    ...chosen.map((i) => `• ${i.name}: ₹${plain2(i.sale_price)} per ${i.unit}`),
    "", note, shop.phone ? `📞 ${shop.phone}` : "",
  ].filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n"), [chosen, note, shop, today]);

  const print = () => {
    const rows = chosen.map((i, n) => `<tr><td>${n + 1}</td><td class="b">${esc(i.name)}</td><td>${esc(i.unit)}</td><td class="r b">₹ ${plain2(i.sale_price)}</td></tr>`).join("");
    printHtml(`<!doctype html><html><head><meta charset="utf-8"><title>Price list ${dmy(today)}</title><style>@page{size:A4;margin:14mm}
      body{font:14px/1.5 Arial,Helvetica,sans-serif;color:#000;margin:0}.head{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #1D5FB0;padding-bottom:10px}
      h1{margin:0;font-size:26px;color:#1D5FB0}table{width:100%;border-collapse:collapse;margin-top:16px}th{text-align:left;background:#EAF2FF;padding:9px 8px;font-size:12px;text-transform:uppercase}
      td{padding:9px 8px;border-bottom:1px solid #ddd}.r{text-align:right}.b{font-weight:700}.note{margin-top:22px;color:#444}</style></head><body>
      <div class="head"><div><h1>${esc(shop.name.toUpperCase())}</h1>${shop.tagline ? `<div>${esc(shop.tagline)}</div>` : ""}${shop.address ? `<div>${esc(shop.address)}</div>` : ""}${shop.phone ? `<div>Phone: ${esc(shop.phone)}</div>` : ""}</div>
      <div style="text-align:right"><div class="b" style="font-size:20px">PRICE LIST</div><div>${dmy(today)}</div></div></div>
      <table><thead><tr><th>#</th><th>Item</th><th>Unit</th><th class="r">Rate</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="note">${esc(note)}</p></body></html>`);
  };
  const wa = (phone?: string) => window.open(`https://wa.me/${phone ? `91${phone.replace(/\D/g, "").slice(-10)}` : ""}?text=${encodeURIComponent(text)}`, "_blank", "noopener");

  return (
    <div className="flex flex-wrap items-start gap-5">
      <div className="card-shadow min-w-0 flex-[2_1_520px] rounded-[18px] border border-line bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-[17px] font-bold">Items ({chosen.length} of {items.length})</h2>
          <div className="flex gap-2">
            <Btn type="button" variant="ghost" onClick={() => setPicked(new Set(items.map((i) => i.id)))}>All</Btn>
            <Btn type="button" variant="ghost" onClick={() => setPicked(new Set())}>None</Btn>
          </div>
        </div>
        {items.map((i) => (
          <label key={i.id} className="flex min-h-14 cursor-pointer items-center gap-3 border-b border-[#F1F4F9] px-5 py-2 hover:bg-[#F8FAFC]">
            <input type="checkbox" checked={picked.has(i.id)} onChange={() => toggle(i.id)} className="size-5 accent-[#1D5FB0]" />
            <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-[15px] font-semibold">{i.name}</span><span className="text-[12px] text-muted">{i.selling ? "Selling now" : "Not sold lately"}{i.stock > 0.0005 ? " · in stock" : ""}</span></span>
            <span className="tnum text-[15px] font-bold">{inr(i.sale_price)}<span className="text-[12px] font-medium text-muted"> / {i.unit}</span></span>
          </label>
        ))}
        {items.length === 0 ? <div className="px-5 py-10 text-center text-muted">No items have a sale rate yet. Add rates under Stock › Weekly rates.</div> : null}
      </div>

      <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-4 md:sticky md:top-[88px]">
        <section className="card-shadow rounded-[18px] border border-line bg-white p-5">
          <h2 className="mb-2 text-[17px] font-bold">Message</h2>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} aria-label="Note at the bottom" className="w-full rounded-xl border border-[#D8DEE8] p-3 text-[14px] outline-none focus:border-brand" />
          <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-[#F1F4F9] p-3 font-sans text-[13px] text-[#334155]">{text}</pre>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <Btn type="button" onClick={print} disabled={!chosen.length}><Icon name="printer" size={16} />Print A4</Btn>
            <Btn type="button" variant="moneyOutline" onClick={() => wa()} disabled={!chosen.length}>WhatsApp…</Btn>
            <Btn type="button" variant="ghost" onClick={() => navigator.clipboard?.writeText(text)} className="col-span-2" disabled={!chosen.length}><Icon name="copy" size={16} />Copy text</Btn>
          </div>
        </section>
        <section className="card-shadow rounded-[18px] border border-line bg-white p-5">
          <h2 className="text-[17px] font-bold">Send to customers</h2>
          <p className="mb-3 mt-0.5 text-[13px] text-muted">{parties.length} parties have a phone number. Tap each to open WhatsApp with the list ready.</p>
          <div className="flex max-h-[360px] flex-col overflow-y-auto">
            {parties.map((p) => (
              <button key={p.id} type="button" disabled={!chosen.length} onClick={() => { wa(p.phone); setSent((s) => new Set(s).add(p.id)); }}
                className="flex min-h-12 cursor-pointer items-center justify-between gap-3 border-0 border-b border-[#F1F4F9] bg-transparent px-0 text-left disabled:opacity-50">
                <span className="flex min-w-0 flex-col"><span className="truncate font-semibold">{p.name}</span><span className="text-[12px] text-muted">{p.phone}{p.last_sale ? ` · last bill ${dmy(p.last_sale)}` : ""}</span></span>
                <span className={`shrink-0 text-[13px] font-semibold ${sent.has(p.id) ? "text-muted" : "text-ok"}`}>{sent.has(p.id) ? "Opened ✓" : "Send"}</span>
              </button>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );
}
