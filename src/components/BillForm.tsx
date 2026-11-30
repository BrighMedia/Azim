"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Combo, { type ComboOption } from "./Combo";
import { Receipt80 } from "./ReceiptView";
import { Btn, Card, CardTitle, Chip, inputCls, labelCls, Notice } from "./ui";
import { saveBill } from "@/app/actions/billing";
import { BILL_TITLES, computeTotals, type BillKind, type PayMode, type ReceiptData, type ShopInfo } from "@/lib/billing";
import { inr, inr2, num, r2 } from "@/lib/format";

export type ItemOpt = { id: number; name: string; unit: string; salePrice: number; purchasePrice: number; stock: number };
export type PartyOpt = { id: number; name: string; balance: number; phone: string | null };
type Line = { key: number; itemId: number | null; search: string; qty: string; rate: string; source: "none" | "item" | "party" | "manual" };
export type BillInitial = {
  id: number; number: string; date: string; partyId: number | null; lines: { itemId: number; qty: number; rate: number }[];
  extraCharge: number; extraName: string; received: number; mode: PayMode; note: string; ownEffect: number;
};

const MODES: { id: PayMode; label: string }[] = [{ id: "cash", label: "Cash" }, { id: "upi", label: "UPI" }, { id: "cheque", label: "Cheque" }];

export default function BillForm({
  kind, items, parties, rates, shop, nextNumber, today, initial, preParty,
}: {
  kind: Extract<BillKind, "sale" | "purchase" | "purchase_order">; items: ItemOpt[]; parties: PartyOpt[]; rates: Record<string, number>;
  shop: ShopInfo; nextNumber: string; today: string; initial?: BillInitial; preParty?: number | null;
}) {
  const router = useRouter();
  const isSale = kind === "sale";
  const base = isSale ? "/sales" : "/purchases";
  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const partyById = useMemo(() => new Map(parties.map((p) => [p.id, p])), [parties]);
  const nextKey = useRef(100);
  const refs = useRef<Record<string, HTMLInputElement | null>>({});

  const blank = (): Line => ({ key: nextKey.current++, itemId: null, search: "", qty: "", rate: "", source: "none" });
  const [partyId, setPartyId] = useState<number | null>(initial ? initial.partyId : preParty ?? null);
  const [partyText, setPartyText] = useState(() => {
    const id = initial ? initial.partyId : preParty ?? null;
    return id ? partyById.get(id)?.name ?? "" : "";
  });
  const [date, setDate] = useState(initial?.date ?? today);
  const [lines, setLines] = useState<Line[]>(() =>
    initial
      ? initial.lines.map((l, i) => ({ key: i, itemId: l.itemId, search: itemById.get(l.itemId)?.name ?? "", qty: String(l.qty), rate: String(l.rate), source: "manual" as const }))
      : [blank()],
  );
  const [extra, setExtra] = useState(String(initial?.extraCharge || ""));
  const [extraName, setExtraName] = useState(initial?.extraName || "Coolie");
  const [note, setNote] = useState(initial?.note ?? "");
  const [mode, setMode] = useState<PayMode>(initial?.mode ?? "cash");
  const [received, setReceived] = useState(initial ? String(initial.received) : "");
  const [receivedTouched, setReceivedTouched] = useState(!!initial);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const filled = lines.filter((l) => l.itemId && Number(l.qty) > 0);
  const calc = computeTotals(filled.map((l) => ({ qty: Number(l.qty), rate: Number(l.rate) || 0 })), Number(extra) || 0);
  const isOrder = kind === "purchase_order";
  const recvNum = receivedTouched ? Number(received) || 0 : isOrder ? 0 : calc.total;
  const paid = Math.min(Math.max(recvNum, 0), calc.total);
  const balance = r2(calc.total - paid);

  const party = partyId ? partyById.get(partyId) : undefined;
  const prevBalance = party ? r2(party.balance - (initial?.partyId === partyId ? initial.ownEffect : 0)) : null;

  function rateFor(itemId: number, pid: number | null): { rate: number; source: "party" | "item" } {
    const r = pid ? rates[`${pid}:${itemId}`] : undefined;
    if (r !== undefined && r > 0) return { rate: r, source: "party" };
    const it = itemById.get(itemId)!;
    return { rate: isSale ? it.salePrice : it.purchasePrice, source: "item" };
  }

  function pickParty(o: ComboOption) {
    setPartyId(o.id);
    setPartyText(o.label);
    setLines((ls) => ls.map((l) => (l.itemId && l.source !== "manual" ? { ...l, ...(() => { const r = rateFor(l.itemId!, o.id); return { rate: String(r.rate), source: r.source }; })() } : l)));
  }
  function pickItem(key: number, o: ComboOption) {
    const r = rateFor(o.id, partyId);
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, itemId: o.id, search: o.label, rate: String(r.rate), source: r.source } : l)));
    setTimeout(() => refs.current[`${key}-qty`]?.focus(), 0);
  }
  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const addLine = () => {
    const l = blank();
    setLines((ls) => [...ls, l]);
    setTimeout(() => refs.current[`${l.key}-item`]?.focus(), 0);
  };
  const removeLine = (key: number) => setLines((ls) => (ls.length > 1 ? ls.filter((l) => l.key !== key) : [blank()]));

  const partyOptions: ComboOption[] = useMemo(
    () => parties.map((p) => ({ id: p.id, label: p.name, hint: p.balance > 0.5 ? `Owes ${inr(p.balance)}` : p.balance < -0.5 ? `You owe ${inr(-p.balance)}` : undefined, tone: p.balance > 0.5 ? "danger" : undefined })),
    [parties],
  );
  const itemOptions: ComboOption[] = useMemo(
    () => items.map((i) => ({ id: i.id, label: i.name, hint: `Stock ${num(i.stock)} ${i.unit}`, tone: i.stock < 0 ? "danger" : undefined })),
    [items],
  );

  async function save(after: "view" | "print" | "new") {
    setErr("");
    setBusy(true);
    const res = await saveBill({
      kind, id: initial?.id, date, partyId,
      lines: filled.map((l) => ({ itemId: l.itemId!, qty: Number(l.qty), rate: Number(l.rate) || 0 })),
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
    lines: filled.map((l) => ({ name: itemById.get(l.itemId!)!.name, qty: Number(l.qty), unit: itemById.get(l.itemId!)!.unit, rate: Number(l.rate) || 0, amount: r2(Number(l.qty) * (Number(l.rate) || 0)) })),
    subtotal: calc.subtotal, extraCharge: Number(extra) || 0, extraName, roundOff: calc.roundOff, total: calc.total, paid, mode: mode.toUpperCase(), balance, prevBalance,
  };
  const enterNext = (e: React.KeyboardEvent, next: () => void) => { if (e.key === "Enter") { e.preventDefault(); next(); } };

  return (
    <div className="flex flex-wrap items-start gap-5 pb-28 md:pb-0">
      <div className="flex min-w-0 flex-[2_1_620px] flex-col gap-4">
        <Card>
          <CardTitle>{isSale ? "Customer" : isOrder ? "Supplier" : "Supplier"}</CardTitle>
          <div className="flex flex-wrap gap-3.5">
            <div className="min-w-[240px] flex-[3_1_260px]">
              <span className={labelCls}>Party</span>
              <Combo big ariaLabel="Party" options={partyOptions} value={partyText} placeholder={isSale ? "Type a name, or leave empty for a cash sale" : "Type the supplier's name"}
                onChange={(t) => { setPartyText(t); if (!t) setPartyId(null); }} onPick={pickParty} autoFocus={!initial && !preParty} />
            </div>
            <label className="flex-[1_1_150px]">
              <span className={labelCls}>Date</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} h-12`} />
            </label>
          </div>
          {party ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {party.balance > 0.5 ? <Chip tone="due">Owes you {inr(party.balance)}</Chip> : party.balance < -0.5 ? <Chip tone="warn">You owe {inr(-party.balance)}</Chip> : <Chip>No balance</Chip>}
              <Chip tone="ok">Party rates fill in automatically</Chip>
              {!party.phone ? <a href={`/parties/${party.id}/edit`} className="text-[13px] font-semibold">Add phone number for WhatsApp</a> : null}
            </div>
          ) : null}
        </Card>

        <Card>
          <CardTitle right={<span className="text-[13px] text-muted">Enter moves along. Ctrl S saves, Ctrl P saves and prints.</span>}>Items</CardTitle>
          <div className="md:overflow-x-auto md:pb-24">
            <div className="md:min-w-[680px]">
              <div className="hidden gap-2.5 border-b border-[#EEEBE3] py-1.5 text-[12px] font-semibold text-muted md:flex">
                <span className="w-6">#</span><span className="flex-1">Item</span><span className="w-24 text-right">Qty</span>
                <span className="w-14">Unit</span><span className="w-28 text-right">Rate</span><span className="w-28 text-right">Amount</span><span className="w-9" />
              </div>
              {lines.map((l, idx) => {
                const it = l.itemId ? itemById.get(l.itemId) : undefined;
                const amt = r2((Number(l.qty) || 0) * (Number(l.rate) || 0));
                return (
                  <div key={l.key} className="flex flex-wrap items-start gap-2 border-b border-[#F2EFE8] py-3 md:flex-nowrap md:gap-2.5 md:py-2">
                    <span className="mt-3 hidden w-6 text-muted md:block">{idx + 1}</span>
                    <div className="min-w-0 flex-1 basis-[60%] md:basis-0">
                      <Combo ariaLabel={`Item ${idx + 1}`} options={itemOptions} value={l.search} placeholder="Type item name"
                        inputRef={(el) => { refs.current[`${l.key}-item`] = el; }}
                        onChange={(t) => update(l.key, { search: t, itemId: null })} onPick={(o) => pickItem(l.key, o)} />
                      {it ? (
                        <div className="mt-1 flex items-center gap-2 text-[12px] text-muted">
                          <span className={it.stock < 0 ? "font-semibold text-danger" : ""}>Stock {num(it.stock)} {it.unit}</span>
                          {l.source === "party" ? <span className="rounded-full bg-brand-soft px-2 font-semibold text-brand">Party rate</span> : null}
                        </div>
                      ) : null}
                    </div>
                    <button type="button" aria-label={`Remove line ${idx + 1}`} onClick={() => removeLine(l.key)} className="size-11 cursor-pointer rounded-lg border-0 bg-transparent text-[20px] text-muted hover:bg-[#F2EFE8] md:order-last md:size-9 md:text-[18px]">×</button>
                    <div className="flex w-full items-start gap-2 md:contents">
                      <div className="flex-1 md:w-24 md:flex-none">
                        <span className="mb-1 block text-[12px] text-muted md:hidden">Qty{it ? ` (${it.unit})` : ""}</span>
                        <input aria-label={`Quantity ${idx + 1}`} inputMode="decimal" value={l.qty} ref={(el) => { refs.current[`${l.key}-qty`] = el; }}
                          onChange={(e) => update(l.key, { qty: e.target.value })} onKeyDown={(e) => enterNext(e, () => refs.current[`${l.key}-rate`]?.focus())}
                          className={`${inputCls} text-right`} />
                      </div>
                      <span className="mt-3 hidden w-14 text-[13px] md:block">{it?.unit ?? ""}</span>
                      <div className="flex-1 md:w-28 md:flex-none">
                        <span className="mb-1 block text-[12px] text-muted md:hidden">Rate</span>
                        <input aria-label={`Rate ${idx + 1}`} inputMode="decimal" value={l.rate} ref={(el) => { refs.current[`${l.key}-rate`] = el; }}
                          onChange={(e) => update(l.key, { rate: e.target.value, source: "manual" })}
                          onKeyDown={(e) => enterNext(e, () => (idx === lines.length - 1 ? addLine() : refs.current[`${lines[idx + 1].key}-item`]?.focus()))}
                          className={`${inputCls} text-right`} />
                      </div>
                      <div className="flex-1 text-right md:w-28 md:flex-none">
                        <span className="mb-1 block text-[12px] text-muted md:hidden">Amount</span>
                        <span className="tnum block pt-2.5 font-semibold md:pt-3">{amt ? inr2(amt) : ""}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-3.5 pt-3.5 md:-mt-20 border-t border-[#EEEBE3] pt-3.5">
            <Btn type="button" variant="outline" onClick={addLine}>Add item</Btn>
            {isSale || kind === "purchase" ? (
              <>
                <label className="w-44"><span className={labelCls}>{isSale ? "Coolie (loading)" : "Extra charge"}</span>
                  <input inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="0" className={`${inputCls} text-right`} /></label>
                <label className="min-w-[200px] flex-[1_1_240px]"><span className={labelCls}>Note on bill</span>
                  <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Vehicle number, delivery note" className={inputCls} /></label>
              </>
            ) : (
              <label className="min-w-[200px] flex-[1_1_240px]"><span className={labelCls}>Note</span>
                <input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} /></label>
            )}
          </div>
        </Card>

        {!isOrder ? (
          <Card>
            <CardTitle>Payment</CardTitle>
            <div className="flex flex-wrap items-end gap-3">
              <div role="group" aria-label="Payment mode" className="flex gap-0.5 rounded-xl bg-[#EAE6DC] p-1">
                {MODES.map((m) => (
                  <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}
                    className={`min-h-10 cursor-pointer rounded-[9px] border-0 px-[18px] ${mode === m.id ? "bg-brand font-semibold text-white" : "bg-transparent font-medium text-[#4F4B43]"}`}>{m.label}</button>
                ))}
              </div>
              <label className="w-52"><span className={labelCls}>{isSale ? "Received now" : "Paid now"}</span>
                <input inputMode="decimal" value={receivedTouched ? received : String(calc.total || "")} onChange={(e) => { setReceivedTouched(true); setReceived(e.target.value); }} className={`${inputCls} text-right font-semibold`} /></label>
              <Btn type="button" variant="ghost" onClick={() => { setReceivedTouched(true); setReceived("0"); }}>On account</Btn>
              <Btn type="button" variant="ghost" onClick={() => setReceivedTouched(false)}>Paid in full</Btn>
            </div>
          </Card>
        ) : null}
      </div>

      <aside className="flex min-w-0 flex-[1_1_380px] flex-col gap-4">
        <Card>
          <CardTitle>Total</CardTitle>
          <div className="flex flex-col gap-2">
            <div className="flex justify-between text-[#4F4B43]"><span>Subtotal</span><span className="tnum">{inr2(calc.subtotal)}</span></div>
            {Number(extra) ? <div className="flex justify-between text-[#4F4B43]"><span>{extraName}</span><span className="tnum">{inr2(Number(extra))}</span></div> : null}
            {calc.roundOff ? <div className="flex justify-between text-[#4F4B43]"><span>Round off</span><span className="tnum">{inr2(calc.roundOff)}</span></div> : null}
            <div className="flex items-baseline justify-between border-t border-[#EEEBE3] pt-2.5"><span className="font-semibold">Total</span><span className="tnum text-[28px] font-bold tracking-tight">{inr(calc.total)}</span></div>
            {!isOrder ? <div className="flex justify-between text-[#4F4B43]"><span>{isSale ? "Received" : "Paid"} ({mode})</span><span className="tnum">{inr(paid)}</span></div> : null}
            {!isOrder && balance > 0 ? <div className="flex justify-between font-semibold text-danger"><span>Balance on account</span><span className="tnum">{inr(balance)}</span></div> : null}
          </div>
        </Card>
        {err ? <Notice tone="danger">{err}</Notice> : null}
        <div className="flex flex-col gap-2.5">
          <Btn type="button" disabled={busy} onClick={() => save("print")} className="min-h-[52px] text-[16px]">Save and print <span className="rounded-md border border-white/50 px-1.5 text-[12px]">Ctrl P</span></Btn>
          <div className="flex gap-2.5">
            {!initial ? <Btn type="button" variant="outline" disabled={busy} onClick={() => save("new")} className="flex-1">Save and new</Btn> : null}
            <Btn type="button" variant="ghost" disabled={busy} onClick={() => save("view")} className="flex-1">Save</Btn>
          </div>
        </div>
        <Card>
          <CardTitle>Print preview</CardTitle>
          <div className="rounded-xl bg-[#EDE9DF] px-2.5 py-5"><div className="shadow-[0_6px_18px_rgba(27,26,23,0.14)]"><Receipt80 r={receipt} /></div></div>
        </Card>
      </aside>
      <div className="no-print fixed inset-x-0 bottom-16 z-20 flex items-center gap-3 border-t border-line bg-white px-4 py-2.5 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] md:hidden">
        <div><div className="text-[12px] text-muted">Total</div><div className="tnum text-[22px] font-bold leading-tight">{inr(calc.total)}</div></div>
        <Btn type="button" disabled={busy} onClick={() => save("print")} className="ml-auto min-h-12 flex-1 text-[16px]">Save and print</Btn>
      </div>
    </div>
  );
}
