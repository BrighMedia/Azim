"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Combo, { type ComboOption } from "./Combo";
import { Receipt80 } from "./ReceiptView";
import { Btn, Card, CardTitle, Chip, Icon, inputCls, labelCls, Notice } from "./ui";
import { saveBill } from "@/app/actions/billing";
import { BILL_TITLES, computeTotals, unitFactor, type BillKind, type PayMode, type ReceiptData, type ShopInfo } from "@/lib/billing";
import { inr, inr2, num, r2 } from "@/lib/format";

export type ItemOpt = { id: number; name: string; unit: string; salePrice: number; purchasePrice: number; stock: number; altUnit?: string | null; altFactor?: number | null };
export type PartyOpt = { id: number; name: string; balance: number; phone: string | null; creditLimit?: number | null };
type Line = { key: number; itemId: number; qty: string; rate: string; unit: string; source: "item" | "party" | "manual" };
export type BillInitial = {
  id: number; number: string; date: string; partyId: number | null; lines: { itemId: number; qty: number; rate: number; unit?: string | null }[];
  extraCharge: number; extraName: string; received: number; mode: PayMode; note: string; ownEffect: number;
};
/** A bill to copy into a new one (Duplicate): same party, items and rates, new number and today's date. */
export type BillCopy = { partyId: number | null; lines: { itemId: number; qty: number; rate: number; unit?: string | null }[]; extraCharge: number; extraName: string; note: string; from: string };

const MODES: { id: PayMode; label: string }[] = [{ id: "cash", label: "Cash" }, { id: "upi", label: "UPI" }, { id: "cheque", label: "Cheque" }];
const initials = (n: string) => n.replace(/[^A-Za-z ]/g, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";

export default function BillForm({
  kind, items, parties, rates, shop, nextNumber, today, initial, preParty, copy,
}: {
  kind: Extract<BillKind, "sale" | "purchase" | "purchase_order">; items: ItemOpt[]; parties: PartyOpt[]; rates: Record<string, number>;
  shop: ShopInfo; nextNumber: string; today: string; initial?: BillInitial; preParty?: number | null; copy?: BillCopy;
}) {
  const router = useRouter();
  const isSale = kind === "sale";
  const isOrder = kind === "purchase_order";
  const base = isSale ? "/sales" : "/purchases";
  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const partyById = useMemo(() => new Map(parties.map((p) => [p.id, p])), [parties]);
  const nextKey = useRef(1000);
  const refs = useRef<Record<string, HTMLInputElement | null>>({});
  const searchRef = useRef<HTMLInputElement | null>(null);

  const start = initial ?? copy;
  const [partyId, setPartyId] = useState<number | null>(start ? start.partyId : preParty ?? null);
  const [partyText, setPartyText] = useState("");
  const [date, setDate] = useState(initial?.date ?? today);
  const [lines, setLines] = useState<Line[]>(() =>
    (start?.lines ?? []).filter((l) => itemById.has(l.itemId)).map((l, i) => {
      const it = itemById.get(l.itemId)!;
      return { key: i, itemId: l.itemId, qty: String(l.qty), rate: String(l.rate), unit: l.unit && l.unit === it.altUnit ? it.altUnit : it.unit, source: "manual" as const };
    }),
  );
  const [search, setSearch] = useState("");
  const [extra, setExtra] = useState(String(start?.extraCharge || ""));
  const [extraName] = useState(start?.extraName || "Coolie");
  const [note, setNote] = useState(start?.note ?? "");
  const [mode, setMode] = useState<PayMode>(initial?.mode ?? "cash");
  const [received, setReceived] = useState(initial ? String(initial.received) : "");
  const [receivedTouched, setReceivedTouched] = useState(!!initial);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const filled = lines.filter((l) => Number(l.qty) > 0);
  const calc = computeTotals(filled.map((l) => ({ qty: Number(l.qty), rate: Number(l.rate) || 0 })), Number(extra) || 0);
  const recvNum = receivedTouched ? Number(String(received).replace(/,/g, "")) || 0 : isOrder ? 0 : calc.total;
  const paid = Math.min(Math.max(recvNum, 0), calc.total);
  const balance = r2(calc.total - paid);

  const party = partyId ? partyById.get(partyId) : undefined;
  const prevBalance = party ? r2(party.balance - (initial?.partyId === partyId ? initial.ownEffect : 0)) : null;
  const newBalance = prevBalance !== null ? r2(prevBalance + (isSale ? balance : -balance)) : null;
  const overLimit = isSale && party?.creditLimit && newBalance !== null && newBalance > party.creditLimit;

  function rateFor(itemId: number, pid: number | null): { rate: number; source: "party" | "item" } {
    const r = pid ? rates[`${pid}:${itemId}`] : undefined;
    if (r !== undefined && r > 0) return { rate: r, source: "party" };
    const it = itemById.get(itemId)!;
    return { rate: isSale ? it.salePrice : it.purchasePrice, source: "item" };
  }

  function pickParty(o: ComboOption) {
    setPartyId(o.id);
    setPartyText("");
    setLines((ls) => ls.map((l) => (l.source !== "manual" ? { ...l, ...(() => { const r = rateFor(l.itemId, o.id); const f = unitFactor(itemById.get(l.itemId)!, l.unit); return { rate: r.rate ? String(r2(r.rate * f)) : "", source: r.source }; })() } : l)));
    setTimeout(() => searchRef.current?.focus(), 0);
  }
  function addItem(o: ComboOption) {
    const r = rateFor(o.id, partyId);
    const key = nextKey.current++;
    setLines((ls) => [...ls, { key, itemId: o.id, qty: "", rate: r.rate ? String(r.rate) : "", unit: itemById.get(o.id)!.unit, source: r.source }]);
    setSearch("");
    setTimeout(() => refs.current[`${key}-qty`]?.focus(), 0);
  }
  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const removeLine = (key: number) => setLines((ls) => ls.filter((l) => l.key !== key));
  /** Switch a line between the item's two units; the rate converts with it. */
  const switchUnit = (l: Line, unit: string) => {
    const it = itemById.get(l.itemId)!;
    const from = unitFactor(it, l.unit), to = unitFactor(it, unit);
    const rate = Number(l.rate) || 0;
    update(l.key, { unit, rate: rate ? String(r2((rate / from) * to)) : l.rate });
  };

  const partyOptions: ComboOption[] = useMemo(
    () => parties.map((p) => ({ id: p.id, label: p.name, sub: p.phone ?? undefined, right: p.balance > 0.5 ? inr(p.balance) : p.balance < -0.5 ? inr(-p.balance) : undefined, rightNote: p.balance > 0.5 ? "owes you" : p.balance < -0.5 ? "you owe" : undefined })),
    [parties],
  );
  const itemOptions: ComboOption[] = useMemo(
    () => items.map((i) => {
      const r = rateFor(i.id, partyId);
      return {
        id: i.id, label: i.name, sub: i.stock > 0.0005 ? `${num(i.stock)} ${i.unit} in stock` : i.stock < -0.0005 ? `${num(i.stock)} ${i.unit} (below zero)` : "Out of stock",
        tone: (i.stock > 0.0005 ? "ok" : "danger") as "ok" | "danger",
        right: r.rate ? inr(r.rate) : undefined, rightNote: r.rate ? (r.source === "party" ? (isSale ? "this party's last rate" : "this supplier's last rate") : isSale ? "sale rate" : "cost price") : undefined,
      };
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, partyId, rates],
  );

  async function save(after: "view" | "print" | "new") {
    setErr("");
    if (!filled.length) { setErr("Add at least one item with a quantity."); return; }
    setBusy(true);
    const res = await saveBill({
      kind, id: initial?.id, date, partyId,
      lines: filled.map((l) => ({ itemId: l.itemId, qty: Number(l.qty), rate: Number(l.rate) || 0, unit: l.unit })),
      extraCharge: Number(extra) || 0, extraName, received: paid, mode, note,
    });
    if (!res.ok) { setErr(res.error); setBusy(false); return; }
    if (after === "new") window.location.assign(`${base}/new`);
    else router.push(`${base}/${res.id}${after === "print" ? "?print=1" : ""}`);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") { e.preventDefault(); if (!busy) void save("print"); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); if (!busy) void save("view"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const receipt: ReceiptData = {
    shop, title: BILL_TITLES[kind], number: initial?.number ?? nextNumber, date, partyName: party?.name ?? (isSale ? "Cash sale" : "-"),
    lines: filled.map((l) => ({ name: itemById.get(l.itemId)!.name, qty: Number(l.qty), unit: l.unit, rate: Number(l.rate) || 0, amount: r2(Number(l.qty) * (Number(l.rate) || 0)) })),
    subtotal: calc.subtotal, extraCharge: Number(extra) || 0, extraName, roundOff: calc.roundOff, total: calc.total, paid, mode: mode.toUpperCase(), balance, prevBalance,
  };
  const enterNext = (e: React.KeyboardEvent, next: () => void) => { if (e.key === "Enter") { e.preventDefault(); next(); } };
  const word = isSale ? "Customer" : "Supplier";

  return (
    <div className="flex flex-wrap items-start gap-5 pb-32 md:pb-0">
      <div className="flex min-w-0 flex-[2_1_600px] flex-col gap-5">
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[17px] font-bold tracking-tight">{word}</h2>
            <label className="flex items-center gap-2 text-[13px] font-semibold text-[#475569]">Date
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} h-11 w-auto`} />
            </label>
          </div>
          {party ? (
            <div className="flex flex-wrap items-center gap-3.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#64748B] to-[#475569] font-bold text-white">{initials(party.name)}</span>
              <span className="flex min-w-[150px] flex-1 flex-col">
                <span className="text-[17px] font-bold">{party.name}</span>
                <span className="text-[13px] text-muted">{party.phone ?? "No phone number"}</span>
              </span>
              <span className="flex flex-col items-end">
                <span className="text-[12px] text-muted">{(prevBalance ?? 0) < -0.5 ? "You owe" : "Owes you now"}</span>
                <span className={`tnum text-[20px] font-extrabold ${(prevBalance ?? 0) > 0.5 ? "text-danger" : "text-ink"}`}>{inr(Math.abs(prevBalance ?? 0))}</span>
              </span>
              <Btn type="button" variant="ghost" onClick={() => { setPartyId(null); setPartyText(""); }}>Change</Btn>
            </div>
          ) : (
            <Combo big rich ariaLabel={word} options={partyOptions} value={partyText} autoFocus={!initial && !preParty && !copy}
              placeholder={isSale ? "Type the customer's name, or leave empty for a cash sale" : "Type the supplier's name"}
              onChange={setPartyText} onPick={pickParty} onEnterEmpty={() => searchRef.current?.focus()} icon={<Icon name="users" size={18} />} />
          )}
          {overLimit ? <div className="mt-3"><Notice tone="danger">After this bill {party?.name} will owe {inr(newBalance ?? 0)}, above their credit limit of {inr(party?.creditLimit ?? 0)}.</Notice></div> : null}
          {copy ? <div className="mt-3"><Chip tone="ok">Copied from estimate {copy.from}</Chip></div> : null}
        </Card>

        <Card>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[17px] font-bold tracking-tight">Items</h2>
            <span className="text-[13px] text-muted">{party ? `Rates fill in from ${party.name}'s last bill` : "Enter moves along · Ctrl S saves · Ctrl P saves and prints"}</span>
          </div>
          {lines.length ? (
            <div className="mb-3">
              <div className="hidden grid-cols-[minmax(0,1fr)_96px_64px_116px_116px_40px] gap-2.5 border-b border-[#EEF2F7] pb-2 text-[12px] font-semibold text-muted md:grid">
                <span>Item</span><span className="text-right">Qty</span><span>Unit</span><span className="text-right">Rate</span><span className="text-right">Amount</span><span />
              </div>
              {lines.map((l, idx) => {
                const it = itemById.get(l.itemId)!;
                const amt = r2((Number(l.qty) || 0) * (Number(l.rate) || 0));
                return (
                  <div key={l.key} className="grid grid-cols-[1fr_1fr_44px] items-center gap-x-2.5 gap-y-2 border-b border-[#F1F4F9] py-3 md:grid-cols-[minmax(0,1fr)_96px_64px_116px_116px_40px] md:py-2.5">
                    <span className="col-span-2 flex min-w-0 flex-col md:col-span-1">
                      <span className="truncate text-[15px] font-semibold">{idx + 1}. {it.name}</span>
                      <span className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
                        <span className={it.stock < 0 ? "font-semibold text-danger" : ""}>{num(it.stock)} {it.unit} in stock{it.altUnit && it.altFactor ? ` (${num(r2(it.stock / Number(it.altFactor)))} ${it.altUnit})` : ""}</span>
                        {l.source === "party" ? <span className="rounded-full bg-brand-soft px-2 font-semibold text-brand">party rate</span> : null}
                      </span>
                    </span>
                    <button type="button" aria-label={`Remove ${it.name}`} onClick={() => removeLine(l.key)} className="row-start-1 col-start-3 flex size-10 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-muted hover:bg-[#F1F4F9] md:col-start-6">
                      <Icon name="x" size={18} />
                    </button>
                    <label className="flex flex-col md:contents">
                      <span className="mb-1 text-[12px] text-muted md:hidden">Qty ({l.unit})</span>
                      <input aria-label={`Quantity of ${it.name}`} inputMode="decimal" value={l.qty} ref={(el) => { refs.current[`${l.key}-qty`] = el; }}
                        onChange={(e) => update(l.key, { qty: e.target.value })} onKeyDown={(e) => enterNext(e, () => refs.current[`${l.key}-rate`]?.focus())}
                        className={`${inputCls} h-12 text-right text-[15px] font-semibold`} />
                    </label>
                    {it.altUnit ? (
                      <select aria-label={`Unit of ${it.name}`} value={l.unit} onChange={(e) => switchUnit(l, e.target.value)} className="col-span-2 h-12 rounded-xl border border-[#D8DEE8] bg-white px-2 text-[14px] md:col-span-1">
                        <option value={it.unit}>{it.unit}</option><option value={it.altUnit}>{it.altUnit}</option>
                      </select>
                    ) : <span className="hidden text-[14px] text-[#334155] md:block">{it.unit}</span>}
                    <label className="flex flex-col md:contents">
                      <span className="mb-1 text-[12px] text-muted md:hidden">Rate per {l.unit}</span>
                      <input aria-label={`Rate of ${it.name}`} inputMode="decimal" value={l.rate} ref={(el) => { refs.current[`${l.key}-rate`] = el; }}
                        onChange={(e) => update(l.key, { rate: e.target.value, source: "manual" })}
                        onKeyDown={(e) => enterNext(e, () => searchRef.current?.focus())}
                        className={`${inputCls} h-12 text-right text-[15px]`} />
                    </label>
                    <span className="tnum col-span-3 text-right text-[15px] font-bold md:col-span-1">{amt ? inr2(amt) : ""}</span>
                  </div>
                );
              })}
            </div>
          ) : null}
          <Combo big rich ariaLabel="Add item" options={itemOptions} value={search} onChange={setSearch} onPick={addItem}
            inputRef={(el) => { searchRef.current = el; }} autoFocus={!!preParty && !initial}
            placeholder={lines.length ? "Add another item…" : "Type an item name to add it"} icon={<Icon name="search" size={18} />}
            onEnterEmpty={() => (isOrder ? undefined : refs.current.received?.focus())} />
          <div className="mt-4 flex flex-wrap gap-3.5">
            {!isOrder ? (
              <label className="flex-[1_1_160px]"><span className={labelCls}>{isSale ? "Coolie (loading)" : "Extra charge"}</span>
                <input inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="0" className={`${inputCls} h-12 text-right`} /></label>
            ) : null}
            <label className="flex-[3_1_240px]"><span className={labelCls}>{isOrder ? "Note" : "Note on bill"}</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Vehicle number, delivery note" className={`${inputCls} h-12`} /></label>
          </div>
        </Card>

        {!isOrder ? (
          <Card>
            <CardTitle>Payment</CardTitle>
            <div className="flex flex-wrap items-end gap-3">
              <div role="group" aria-label="Payment mode" className="flex gap-1 rounded-xl bg-[#EEF2F7] p-1">
                {MODES.map((m) => (
                  <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}
                    className={`min-h-11 cursor-pointer rounded-[9px] border-0 px-[18px] text-[14px] font-semibold ${mode === m.id ? "bg-brand text-white" : "bg-transparent text-[#475569]"}`}>{m.label}</button>
                ))}
              </div>
              <label className="flex-[1_1_180px]"><span className={labelCls}>{isSale ? "Received now" : "Paid now"}</span>
                <input inputMode="decimal" ref={(el) => { refs.current.received = el; }} value={receivedTouched ? received : String(calc.total || "")}
                  onChange={(e) => { setReceivedTouched(true); setReceived(e.target.value); }} className={`${inputCls} h-12 text-right text-[16px] font-semibold`} /></label>
              <Btn type="button" variant={receivedTouched && Number(received) === 0 ? "primary" : "ghost"} onClick={() => { setReceivedTouched(true); setReceived("0"); }} className="min-h-12">On account</Btn>
              <Btn type="button" variant={!receivedTouched ? "primary" : "ghost"} onClick={() => setReceivedTouched(false)} className="min-h-12">Paid in full</Btn>
            </div>
            {party && balance > 0 ? <p className="mt-3 text-[13px] text-muted">{inr(balance)} goes on {party.name}&apos;s account. New balance: <b className="text-ink">{inr(Math.abs(newBalance ?? 0))}</b>{(newBalance ?? 0) < 0 ? " (you owe)" : ""}.</p> : null}
            {!party && balance > 0 && isSale ? <p className="mt-3 text-[13px] font-semibold text-danger">Pick a customer, or mark it paid in full: a cash sale cannot be left on account.</p> : null}
          </Card>
        ) : null}
      </div>

      <aside className="flex min-w-0 flex-[1_1_330px] flex-col gap-4 md:sticky md:top-[88px]">
        <section className="hero rounded-[20px] p-5">
          <div className="flex justify-between text-[14px] text-[#DCE8F8]"><span>Items ({filled.length})</span><span className="tnum">{inr2(calc.subtotal)}</span></div>
          {Number(extra) ? <div className="mt-1.5 flex justify-between text-[14px] text-[#DCE8F8]"><span>{extraName}</span><span className="tnum">{inr2(Number(extra))}</span></div> : null}
          {calc.roundOff ? <div className="mt-1.5 flex justify-between text-[14px] text-[#DCE8F8]"><span>Round off</span><span className="tnum">{inr2(calc.roundOff)}</span></div> : null}
          <div className="my-3.5 h-px bg-white/20" />
          <div className="text-[14px] text-[#DCE8F8]">Total</div>
          <div className="tnum text-[40px] font-extrabold leading-tight tracking-tight">{inr(calc.total)}</div>
          {!isOrder ? <div className="text-[13px] text-[#CFDDF2]">{balance > 0 ? `On account ${inr(balance)} · received ${inr(paid)}` : `Paid in full (${mode.toUpperCase()})`}</div> : null}
        </section>
        {err ? <Notice tone="danger">{err}</Notice> : null}
        {!isOrder ? (
          <button type="button" disabled={busy} onClick={() => save("print")} className="flex min-h-[58px] cursor-pointer items-center justify-center gap-2.5 rounded-2xl border-0 bg-money text-[17px] font-bold text-white shadow-[0_8px_20px_rgba(5,150,105,0.28)] hover:bg-ok disabled:opacity-60">
            <Icon name="printer" size={20} />{busy ? "Saving…" : "Save and print"}<span className="rounded-md bg-white/20 px-2 text-[12px]">Ctrl P</span>
          </button>
        ) : null}
        <div className="grid grid-cols-2 gap-2.5">
          {!initial ? <Btn type="button" variant="outline" disabled={busy} onClick={() => save("new")} className="min-h-12">Save and new</Btn> : null}
          <Btn type="button" variant={isOrder ? "primary" : "ghost"} disabled={busy} onClick={() => save("view")} className={`min-h-12 ${initial ? "col-span-2" : ""}`}>{initial ? "Save changes" : "Save only"}</Btn>
        </div>
        <Card>
          <div className="flex items-baseline justify-between"><CardTitle>Receipt preview</CardTitle><span className="text-[12px] text-muted">80 mm</span></div>
          <div className="rounded-xl bg-[#F1F4F9] px-2.5 py-5"><div className="shadow-[0_6px_18px_rgba(15,23,42,0.12)]"><Receipt80 r={receipt} /></div></div>
        </Card>
      </aside>

      <div className="no-print fixed inset-x-0 bottom-[68px] z-20 flex items-center gap-3 border-t border-line bg-white px-4 py-2.5 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] md:hidden">
        <div><div className="text-[12px] text-muted">Total</div><div className="tnum text-[22px] font-extrabold leading-tight">{inr(calc.total)}</div></div>
        <button type="button" disabled={busy} onClick={() => save(isOrder ? "view" : "print")} className="ml-auto min-h-12 flex-1 cursor-pointer rounded-xl border-0 bg-money text-[16px] font-bold text-white disabled:opacity-60">{busy ? "Saving…" : isOrder ? "Save order" : "Save and print"}</button>
      </div>
    </div>
  );
}
