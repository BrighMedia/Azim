"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import PrintActions from "./PrintActions";
import DuesActions from "./DuesActions";
import { Chip, Icon, LinkBtn } from "./ui";
import type { ReceiptData } from "@/lib/billing";
import { saleStatus } from "@/lib/billing";
import { dmy, inr, inr2, KIND_LABEL, num } from "@/lib/format";
import { remindText, waLink } from "@/lib/whatsapp";
import { cancelTxn } from "@/app/actions/billing";
import { quickAdjust, recordPayment, setStock, updatePartyQuick } from "@/app/actions/quick";
import { deleteItems, setItemPrices } from "@/app/actions/stock";

// Every estimate, party and item opens in a side panel (full screen on a phone). What the list already knows shows at once;
// the rest arrives a moment later and is remembered for a minute, so the second tap is instant. Payments, stock changes and
// price edits are saved from inside the panel without leaving the page.

type Kind = "bill" | "party" | "item";
export type Summary = { title: string; sub?: string; amount?: string; amountTone?: "due" | "ok" | "warn" | ""; chip?: string };
type Target = { kind: Kind; id: number; href: string; summary: Summary };

type BillData = { kind: string; status: string; due: number; phone: string | null; partyId: number | null; note: string | null; createdBy: string | null; balance: number; paid: number; total: number; r: ReceiptData };
type Led = { txn_id: number; txn_date: string; kind: string; number: string | null; note: string | null; effect: number; run: number };
type PartyData = {
  id: number; name: string; phone: string | null; address: string | null; credit_limit: number | null; balance: number; entries: number; oldest: string | null;
  ledger: Led[]; bills: { id: number; number: string | null; txn_date: string; total: number; due: number; age: number }[];
  payments: { id: number; kind: string; number: string | null; txn_date: string; amount: number; note: string | null; mode: string | null }[]; shop: string; owner: boolean;
  shopInfo: import("@/lib/billing").ShopInfo;
};
type ItemData = {
  id: number; name: string; unit: string; sale_price: number; purchase_price: number | null; min_stock: number; stock: number; owner: boolean;
  moves: { mdate: string; qty: number; source: string; ref: string | null; party: string | null }[]; rates: { name: string; sale_rate: number }[];
  history: { sale_price: number; purchase_price: number | null; changed_on: string; changed_by: string | null; note: string | null }[];
};

const TTL = 60_000;
const cache = new Map<string, { at: number; data: unknown }>();
const inflight = new Map<string, Promise<unknown>>();

function load(kind: Kind, id: number, fresh = false): Promise<unknown> {
  const key = `${kind}:${id}`;
  const hit = cache.get(key);
  if (!fresh && hit && Date.now() - hit.at < TTL) return Promise.resolve(hit.data);
  const run = inflight.get(key);
  if (run && !fresh) return run;
  const p = fetch(`/api/quick/${kind}/${id}`, { credentials: "same-origin", cache: "no-store" })
    .then(async (r) => {
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Could not load this.");
      const data = await r.json();
      cache.set(key, { at: Date.now(), data });
      return data;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
/** After any save, everything remembered may be out of date. */
const forgetAll = () => cache.clear();

type Ctx = { open: (t: Target) => void };
const QuickCtx = createContext<Ctx | null>(null);
/** Opens the side panel for an estimate, party or item from anywhere (search, lists, dashboard). */
export const useQuickView = () => useContext(QuickCtx);
export type QuickTarget = Target;

/** A normal link (so Ctrl-click and no-JavaScript still work) that opens the side panel on a plain tap. */
export function QuickLink({ kind, id, href, summary, className, children }: { kind: Kind; id: number; href: string; summary: Summary; className?: string; children: ReactNode }) {
  const ctx = useContext(QuickCtx);
  const warm = () => void load(kind, id).catch(() => {});
  return (
    <a
      href={href}
      className={className}
      onPointerEnter={warm}
      onTouchStart={warm}
      onClick={(e) => {
        if (!ctx || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        ctx.open({ kind, id, href, summary });
      }}
    >
      {children}
    </a>
  );
}

export function QuickViewProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<Target | null>(null);
  const path = usePathname();
  const open = useCallback((t: Target) => setTarget(t), []);
  const close = useCallback(() => setTarget(null), []);
  useEffect(() => setTarget(null), [path]);
  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [target, close]);
  return (
    <QuickCtx.Provider value={{ open }}>
      {children}
      {target ? <Panel key={`${target.kind}:${target.id}`} target={target} onClose={close} /> : null}
    </QuickCtx.Provider>
  );
}

function useData<T>(kind: Kind, id: number) {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    load(kind, id, tick > 0).then((d) => live && setState({ data: d as T, error: null })).catch((e: Error) => live && setState({ data: null, error: e.message }));
    return () => { live = false; };
  }, [kind, id, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

/** Called after a save: refresh the panel and the page underneath. */
function useAfterSave(reload: () => void) {
  const router = useRouter();
  return () => { forgetAll(); reload(); router.refresh(); };
}

function Panel({ target, onClose }: { target: Target; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus(), []);
  const s = target.summary;
  return (
    <div className="no-print fixed inset-0 z-50 flex justify-end bg-[rgba(15,23,42,0.45)]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={s.title} className="panel-in flex h-full w-full flex-col bg-white shadow-2xl md:w-[540px]">
        {target.kind === "bill" ? <BillPanel target={target} onClose={onClose} closeRef={closeRef} /> : target.kind === "party" ? <PartyPanel target={target} onClose={onClose} closeRef={closeRef} /> : <ItemPanel target={target} onClose={onClose} closeRef={closeRef} />}
      </div>
    </div>
  );
}

type PanelProps = { target: Target; onClose: () => void; closeRef: React.RefObject<HTMLButtonElement | null> };

const CloseBtn = ({ onClose, closeRef, light = false }: { onClose: () => void; closeRef: React.RefObject<HTMLButtonElement | null>; light?: boolean }) => (
  <button ref={closeRef} onClick={onClose} aria-label="Close" className={`flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 ${light ? "bg-white/15 text-white hover:bg-white/25" : "bg-[#F1F4F9] text-[#475569] hover:bg-[#E6EAF0]"}`}><Icon name="x" /></button>
);
const Skel = ({ rows = 4 }: { rows?: number }) => (
  <div className="animate-pulse space-y-3 p-6" aria-busy="true" aria-label="Loading">
    {Array.from({ length: rows }, (_, i) => <div key={i} className="h-6 rounded-lg bg-[#EEF2F7]" style={{ width: `${92 - i * 11}%` }} />)}
  </div>
);
const Err = ({ msg, href }: { msg: string; href: string }) => (
  <div className="m-6 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-[14px] text-danger">{msg} <Link href={href} className="font-semibold">Open the full page</Link></div>
);
function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-line px-5">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={t.id === value} onClick={() => onChange(t.id)}
          className={`min-h-12 shrink-0 cursor-pointer border-0 border-b-[3px] bg-transparent px-3 text-[14px] ${t.id === value ? "border-brand font-bold text-brand" : "border-transparent font-medium text-[#475569]"}`}>{t.label}</button>
      ))}
    </div>
  );
}
const Field = ({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) => (
  <label className={`flex flex-col gap-1 text-[12px] font-semibold text-[#475569] ${className}`}>{label}{children}</label>
);
const inp = "h-12 w-full rounded-xl border border-[#D8DEE8] bg-white px-3 text-[15px] text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";
function Seg<T extends string>({ value, options, onChange, tone = "brand" }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; tone?: "brand" | "money" }) {
  return (
    <div role="group" className="flex gap-1 rounded-xl bg-[#EEF2F7] p-1">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}
          className={`min-h-10 cursor-pointer rounded-[9px] border-0 px-3.5 text-[14px] font-semibold ${o.id === value ? (tone === "money" ? "bg-money text-white" : "bg-brand text-white") : "bg-transparent text-[#475569]"}`}>{o.label}</button>
      ))}
    </div>
  );
}
const Msg = ({ m }: { m: { ok: boolean; text: string } | null }) => (m ? <div role="status" className={`rounded-xl px-3 py-2 text-[13px] font-medium ${m.ok ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger"}`}>{m.text}</div> : null);

const ageText = (d: number) => (d >= 60 ? `${Math.round(d / 30)} months` : d >= 1 ? `${d} days` : "today");

/* ───────────── Estimate / bill ───────────── */

function PaymentForm({ partyId, defaultAmount, dir, againstId, onSaved, owner }: { partyId: number; defaultAmount: number; dir: "in" | "out"; againstId?: number; onSaved: () => void; owner: boolean }) {
  const [amount, setAmount] = useState(defaultAmount > 0 ? String(Math.round(defaultAmount * 100) / 100) : "");
  const [mode, setMode] = useState<"cash" | "upi" | "cheque">("cash");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (dir === "out" && !owner) return null;
  const save = async () => {
    setBusy(true); setMsg(null);
    const r = await recordPayment({ partyId, amount, mode, dir, note, againstId });
    setBusy(false);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    setMsg({ ok: true, text: `Saved ${inr(Number(amount.replace(/,/g, "")))} ${dir === "in" ? "received" : "paid"}.` });
    setAmount(""); setNote("");
    onSaved();
  };
  return (
    <section className={`flex flex-col gap-3 rounded-2xl border p-4 ${dir === "in" ? "border-[#A7F3D0] bg-ok-soft" : "border-warn-line bg-warn-bg"}`}>
      <h3 className={`text-[15px] font-bold ${dir === "in" ? "text-[#065F46]" : "text-warn-ink"}`}>{dir === "in" ? (againstId ? "Record a payment for this bill" : "Payment received") : "Payment made to this supplier"}</h3>
      <div className="flex flex-wrap items-end gap-2.5">
        <Field label="Amount" className="flex-[1_1_130px]"><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inp} text-right text-[16px] font-semibold`} /></Field>
        <Seg value={mode} onChange={setMode} tone="money" options={[{ id: "cash", label: "Cash" }, { id: "upi", label: "UPI" }, { id: "cheque", label: "Cheque" }]} />
      </div>
      <div className="flex flex-wrap items-end gap-2.5">
        <Field label="Note (optional)" className="flex-[3_1_180px]"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder={mode === "cheque" ? "Cheque number and date" : "Reference"} className={inp} /></Field>
        <button type="button" disabled={busy} onClick={save} className={`min-h-12 flex-[1_1_120px] cursor-pointer rounded-xl border-0 px-5 text-[15px] font-bold text-white disabled:opacity-60 ${dir === "in" ? "bg-ok" : "bg-buy"}`}>{busy ? "Saving…" : "Save payment"}</button>
      </div>
      <Msg m={msg} />
    </section>
  );
}

function BillPanel({ target, onClose, closeRef }: PanelProps) {
  const { data: d, error, reload } = useData<BillData>("bill", target.id);
  const after = useAfterSave(reload);
  const [busy, setBusy] = useState(false);
  const s = target.summary;
  const head = (
    <div className="flex items-start gap-3 border-b border-line px-5 py-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2"><h2 className="truncate text-[21px] font-extrabold tracking-tight">{s.title}</h2>
          {d ? (d.status === "cancelled" ? <Chip tone="due">Cancelled</Chip> : (() => { const st = saleStatus(d.kind === "sale" ? d.due : d.balance, d.paid, d.balance); return <Chip tone={st.tone}>{st.label}</Chip>; })()) : s.chip ? <Chip>{s.chip}</Chip> : null}
        </div>
        <div className="truncate text-[14px] text-muted">{d ? <>{d.partyId ? <Link href={`/parties/${d.partyId}`} className="font-semibold">{d.r.partyName}</Link> : d.r.partyName} · {dmy(d.r.date)}</> : s.sub}</div>
      </div>
      {s.amount ? <div className="tnum shrink-0 text-[21px] font-extrabold">{d ? inr(d.total) : s.amount}</div> : null}
      <CloseBtn onClose={onClose} closeRef={closeRef} />
    </div>
  );
  if (error) return <>{head}<Err msg={error} href={target.href} /></>;
  if (!d) return <>{head}<Skel rows={6} /></>;
  const { r } = d;
  const cancelled = d.status === "cancelled";
  const isSale = d.kind === "sale";
  const phone = d.phone ? `91${d.phone.replace(/\D/g, "").slice(-10)}` : null;
  const text = `${r.shop.name}\n${r.title} ${r.number}, ${dmy(r.date)}\nTotal ${inr(d.total)}${d.paid ? `, received ${inr(d.paid)}` : ""}${d.due > 0.5 ? `, unpaid ${inr(d.due)}` : ""}\n${r.shop.footer ?? "Thank you."}`;
  const base = target.href.replace(/\/\d+$/, "");
  const doCancel = async () => {
    if (!confirm(`Cancel ${r.title} ${r.number}? It will stop counting in stock and in the party's balance.`)) return;
    setBusy(true); await cancelTxn(target.id); setBusy(false); after();
  };
  return (
    <>
      {head}
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
        <div className="overflow-hidden rounded-2xl border border-line">
          {r.lines.map((l, i) => (
            <div key={i} className="flex items-start justify-between gap-3 border-b border-[#F1F4F9] px-4 py-3 last:border-0">
              <div className="min-w-0"><div className="font-semibold">{l.name}</div><div className="text-[13px] text-muted">{num(l.qty)} {l.unit} × {inr2(l.rate)}</div></div>
              <div className="tnum shrink-0 font-bold">{inr2(l.amount)}</div>
            </div>
          ))}
          {r.extraCharge ? <div className="flex justify-between border-t border-[#F1F4F9] px-4 py-2.5 text-[14px] text-[#475569]"><span>{r.extraName || "Extra"}</span><span className="tnum">{inr2(r.extraCharge)}</span></div> : null}
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between text-[16px] font-bold"><span>Total</span><span className="tnum">{inr2(r.total)}</span></div>
          {r.roundOff ? <div className="flex justify-between text-[13px] text-muted"><span>Round off</span><span className="tnum">{inr2(r.roundOff)}</span></div> : null}
          <div className="flex justify-between text-[14px] text-[#475569]"><span>Received when billed{r.mode ? ` (${r.mode})` : ""}</span><span className="tnum">{inr2(r.paid)}</span></div>
          {isSale && !cancelled ? <div className={`flex justify-between text-[15px] font-bold ${d.due > 0.5 ? "text-danger" : "text-ok"}`}><span>{d.due > 0.5 ? "Still unpaid" : "Fully paid"}</span><span className="tnum">{d.due > 0.5 ? inr2(d.due) : ""}</span></div> : null}
          {d.note ? <div className="mt-1 text-[13px] text-muted">Note: {d.note}</div> : null}
        </div>

        {cancelled ? <div className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-[14px] text-danger">This bill is cancelled. It no longer counts in stock or in the party&apos;s balance.</div> : (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <LinkBtn href={`${base}/${target.id}/edit`} variant="outline" className="min-h-12"><Icon name="edit" size={17} />Edit bill</LinkBtn>
              {isSale ? <LinkBtn href={`/sales/new?from=${target.id}`} variant="ghost" className="min-h-12"><Icon name="copy" size={17} />Duplicate</LinkBtn> : <LinkBtn href={target.href} variant="ghost" className="min-h-12">Open full page</LinkBtn>}
            </div>
            <PrintActions receipt={r} />
            {isSale && d.partyId && d.due > 0.5 ? <PaymentForm partyId={d.partyId} defaultAmount={d.due} dir="in" againstId={target.id} onSaved={after} owner /> : null}
            <div className="flex flex-wrap gap-2.5">
              {phone ? <a href={`https://wa.me/${phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-xl border border-money px-4 text-[14px] font-semibold text-ok no-underline">Send on WhatsApp</a>
                : d.partyId ? <Link href={`/parties/${d.partyId}/edit`} className="inline-flex min-h-11 items-center rounded-xl border border-line px-4 text-[14px] font-semibold text-[#334155] no-underline">Add phone for WhatsApp</Link> : null}
              {isSale ? <LinkBtn href={target.href} variant="ghost">Open full page</LinkBtn> : null}
              <button type="button" disabled={busy} onClick={doCancel} className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-[#FECACA] bg-white px-4 text-[14px] font-semibold text-danger disabled:opacity-60">Cancel bill</button>
            </div>
          </>
        )}
        <p className="text-[12px] text-muted">Entered by {d.createdBy ?? "unknown"}. Editing keeps the same number; every change is logged.</p>
      </div>
    </>
  );
}

/* ───────────── Party ───────────── */

function PartyPanel({ target, onClose, closeRef }: PanelProps) {
  const { data: d, error, reload } = useData<PartyData>("party", target.id);
  const after = useAfterSave(reload);
  const qv = useQuickView();
  const [tab, setTab] = useState<"bills" | "payments" | "statement" | "details">("bills");
  const [payOpen, setPayOpen] = useState(false);
  const s = target.summary;
  const bal = d?.balance ?? 0;
  const initials = (d?.name ?? s.title).replace(/[^A-Za-z ]/g, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";
  const head = (
    <div className="hero px-5 pb-5 pt-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="flex size-[52px] shrink-0 items-center justify-center rounded-2xl bg-white/20 text-[17px] font-extrabold">{initials}</span>
          <div className="min-w-0">
            <h2 className="truncate text-[21px] font-extrabold tracking-tight">{d?.name ?? s.title}</h2>
            <p className="truncate text-[14px] text-[#DCE8F8]">{d ? (d.phone ? <a href={`tel:${d.phone}`} className="text-white">{d.phone}</a> : "No phone number") : s.sub}</p>
          </div>
        </div>
        <CloseBtn onClose={onClose} closeRef={closeRef} light />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2.5">
        <div className="glass rounded-2xl p-3"><div className="text-[12px] text-[#DCE8F8]">{bal < -0.5 ? "You owe" : "Owes you"}</div><div className="tnum text-[19px] font-extrabold">{d ? inr(Math.abs(bal)) : s.amount ?? "…"}</div></div>
        <div className="glass rounded-2xl p-3"><div className="text-[12px] text-[#DCE8F8]">Unpaid bills</div><div className="text-[19px] font-extrabold">{d ? d.bills.length : "…"}</div></div>
        <div className="glass rounded-2xl p-3"><div className="text-[12px] text-[#DCE8F8]">Oldest unpaid</div><div className="text-[19px] font-extrabold">{d ? (d.oldest ? ageText(d.bills.reduce((m, b) => Math.max(m, b.age), 0)) : "None") : "…"}</div></div>
      </div>
    </div>
  );
  if (error) return <>{head}<Err msg={error} href={target.href} /></>;
  if (!d) return <>{head}<Skel rows={6} /></>;
  const wa = d.phone && bal > 0.5 ? waLink(d.phone, remindText(d.shop, d.name, bal)) : null;
  const supplier = bal < -0.5;
  const openBill = (b: { id: number; number: string | null; txn_date: string; total: number }) => qv?.open({ kind: "bill", id: b.id, href: `/sales/${b.id}`, summary: { title: `Estimate ${b.number ?? b.id}`, sub: `${d.name} · ${dmy(b.txn_date)}`, amount: inr(b.total) } });
  return (
    <>
      {head}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="grid grid-cols-2 gap-2.5 px-5 pt-4">
          <button type="button" onClick={() => setPayOpen((v) => !v)} className={`inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-0 text-[15px] font-bold text-white ${supplier ? "bg-buy" : "bg-money"}`}><Icon name="cash" size={18} />{supplier ? "Pay supplier" : "Receive payment"}</button>
          <LinkBtn href={`/sales/new?party=${d.id}`} className="min-h-12"><Icon name="plus" size={17} />New sale</LinkBtn>
          {wa ? <a href={wa} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-money text-[14px] font-semibold text-ok no-underline">WhatsApp reminder</a>
            : <button type="button" onClick={() => setTab("details")} className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-line bg-white text-[14px] font-semibold text-[#334155]">{d.phone ? "Nothing to remind" : "Add phone number"}</button>}
          <LinkBtn href={`/statement/${d.id}`} variant="ghost" target="_blank" className="min-h-11">Statement PDF</LinkBtn>
        </div>
        {bal > 0.5 ? (
          <div className="mx-5 mt-4 rounded-2xl border border-line bg-[#F8FAFC] p-3.5">
            <div className="mb-2.5 flex items-baseline justify-between"><span className="text-[14px] font-bold">Total to pay: <span className="tnum text-danger">{inr(bal)}</span></span><span className="text-[12px] text-muted">{d.bills.length} unpaid bills</span></div>
            <DuesActions partyId={d.id} data={d} compact />
          </div>
        ) : null}
        {payOpen ? <div className="px-5 pt-4"><PaymentForm partyId={d.id} defaultAmount={Math.abs(bal)} dir={supplier ? "out" : "in"} onSaved={after} owner={d.owner} /></div> : null}
        {d.credit_limit && bal > d.credit_limit ? <div className="mx-5 mt-4 rounded-xl border border-danger/30 bg-danger-soft px-4 py-2.5 text-[13px] font-semibold text-danger">Over the credit limit of {inr(d.credit_limit)}</div> : null}
        <div className="mt-4"><Tabs value={tab} onChange={setTab} tabs={[{ id: "bills", label: `Unpaid bills (${d.bills.length})` }, { id: "payments", label: "Payments" }, { id: "statement", label: "Statement" }, { id: "details", label: "Details" }]} /></div>
        <div className="px-5 pb-8 pt-2">
          {tab === "bills" ? (
            d.bills.length === 0 ? <div className="py-8 text-center text-muted">No unpaid bills.</div> : d.bills.map((b) => (
              <button key={b.id} type="button" onClick={() => openBill(b)} className="flex min-h-16 w-full cursor-pointer items-center gap-3 border-0 border-b border-[#F1F4F9] bg-transparent px-0 text-left">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand"><Icon name="receipt" size={18} /></span>
                <span className="flex min-w-0 flex-1 flex-col"><span className="font-semibold">Estimate {b.number ?? b.id}</span><span className="text-[12px] text-muted">{dmy(b.txn_date)} · {ageText(b.age)} ago</span></span>
                <span className="flex flex-col items-end gap-1"><span className="tnum font-bold">{inr(b.total)}</span>{b.due < b.total - 0.5 ? <Chip tone="warn">{inr(b.due)} unpaid</Chip> : <Chip tone="due">Unpaid</Chip>}</span>
              </button>
            ))
          ) : tab === "payments" ? (
            d.payments.length === 0 ? <div className="py-8 text-center text-muted">No payments recorded.</div> : d.payments.map((p) => (
              <div key={p.id} className="flex min-h-14 items-center justify-between gap-3 border-b border-[#F1F4F9]">
                <span className="flex min-w-0 flex-col"><span className="font-semibold">{p.kind === "payment_in" ? "Received" : "Paid out"} {p.mode ? `· ${p.mode.toUpperCase()}` : ""}</span><span className="truncate text-[12px] text-muted">{dmy(p.txn_date)}{p.note ? ` · ${p.note}` : ""}</span></span>
                <span className={`tnum shrink-0 font-bold ${p.kind === "payment_in" ? "text-ok" : "text-buy"}`}>{inr(p.amount)}</span>
              </div>
            ))
          ) : tab === "statement" ? (
            <>
              {d.ledger.map((l) => (
                <div key={l.txn_id} className="flex min-h-14 items-center justify-between gap-3 border-b border-[#F1F4F9]">
                  <span className="flex min-w-0 flex-col"><span className="font-medium">{l.note?.startsWith("Balance set from owner sheet") ? "Balance correction" : `${KIND_LABEL[l.kind] ?? l.kind} ${l.number ?? ""}`}</span><span className="text-[12px] text-muted">{dmy(l.txn_date)}</span></span>
                  <span className="flex flex-col items-end"><span className={`tnum font-semibold ${l.effect > 0 ? "text-danger" : "text-ok"}`}>{l.effect > 0 ? "+" : "−"}{inr(Math.abs(l.effect))}</span><span className="tnum text-[12px] text-muted">bal {inr(l.run)}</span></span>
                </div>
              ))}
              <Link href={target.href} className="mt-3 inline-block text-[14px] font-semibold">{d.entries > d.ledger.length ? `See all ${d.entries} entries` : "Open full statement"}</Link>
            </>
          ) : (
            <PartyDetails d={d} onSaved={after} />
          )}
        </div>
      </div>
    </>
  );
}

function PartyDetails({ d, onSaved }: { d: PartyData; onSaved: () => void }) {
  const [phone, setPhone] = useState(d.phone ?? "");
  const [address, setAddress] = useState(d.address ?? "");
  const [limit, setLimit] = useState(d.credit_limit ? String(d.credit_limit) : "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const save = async () => {
    setBusy(true); setMsg(null);
    const r = await updatePartyQuick({ id: d.id, phone, address, creditLimit: limit });
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: "Saved." } : { ok: false, text: r.error });
    if (r.ok) onSaved();
  };
  return (
    <div className="flex flex-col gap-3 pt-3">
      <Field label="Phone (for WhatsApp)"><input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile number" className={inp} /></Field>
      <Field label="Address"><input value={address} onChange={(e) => setAddress(e.target.value)} className={inp} /></Field>
      <Field label="Credit limit (warns while billing)"><input inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="No limit" className={`${inp} text-right`} /></Field>
      <div className="flex flex-wrap gap-2.5">
        <button type="button" disabled={busy} onClick={save} className="min-h-12 cursor-pointer rounded-xl border-0 bg-brand px-6 text-[15px] font-bold text-white disabled:opacity-60">{busy ? "Saving…" : "Save details"}</button>
        <LinkBtn href={`/parties/${d.id}/edit`} variant="ghost">More details</LinkBtn>
      </div>
      <Msg m={msg} />
    </div>
  );
}

/* ───────────── Item ───────────── */

const SRC: Record<string, string> = { sale: "Sale", purchase: "Purchase", sale_return: "Sale return", purchase_return: "Purchase return", opening: "Opening stock", add: "Stock added", reduce: "Stock reduced", count: "Stock count" };

function ItemPanel({ target, onClose, closeRef }: PanelProps) {
  const { data: d, error, reload } = useData<ItemData>("item", target.id);
  const after = useAfterSave(reload);
  const [tab, setTab] = useState<"history" | "rates" | "prices">("history");
  const s = target.summary;
  const head = (
    <div className="flex items-start gap-3 border-b border-line px-5 py-4">
      <div className="min-w-0 flex-1"><h2 className="truncate text-[21px] font-extrabold tracking-tight">{d?.name ?? s.title}</h2><div className="text-[14px] text-muted">{d ? `Sale ${inr(d.sale_price)} per ${d.unit}` : s.sub ?? "Item"}</div></div>
      <CloseBtn onClose={onClose} closeRef={closeRef} />
    </div>
  );
  if (error) return <>{head}<Err msg={error} href={target.href} /></>;
  if (!d) return <>{head}<Skel rows={6} /></>;
  const worth = d.purchase_price && d.stock > 0 ? d.stock * d.purchase_price : null;
  return (
    <>
      {head}
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
        <div className={`flex items-end justify-between gap-3 rounded-2xl border p-4 ${d.stock < 0 ? "border-danger/30 bg-danger-soft" : "border-[#A7F3D0] bg-ok-soft"}`}>
          <div><div className={`text-[13px] ${d.stock < 0 ? "text-danger" : "text-[#065F46]"}`}>In stock now</div><div className={`tnum text-[32px] font-extrabold ${d.stock < 0 ? "text-danger" : "text-[#064E3B]"}`}>{num(d.stock)} {d.unit}</div></div>
          {worth !== null ? <div className="text-right text-[13px] text-[#065F46]">Worth {inr(worth)}<br />at cost</div> : d.stock < 0 ? <div className="text-right text-[13px] text-danger">Below zero: a purchase<br />is missing or a count is needed</div> : null}
        </div>
        <StockChange d={d} onSaved={after} />
        <PriceEdit d={d} onSaved={after} />
        <div>
          <Tabs value={tab} onChange={setTab} tabs={[{ id: "history", label: "Stock history" }, { id: "prices", label: "Price history" }, { id: "rates", label: `Party rates (${d.rates.length})` }]} />
          {tab === "history" ? d.moves.map((m, i) => (
            <div key={i} className="flex min-h-14 items-center justify-between gap-3 border-b border-[#F1F4F9]">
              <span className="flex min-w-0 flex-col"><span className="truncate font-medium">{SRC[m.source] ?? m.source}{m.ref && !["count", "add", "reduce", "opening"].includes(m.source) ? ` ${m.ref}` : ""}{m.party ? ` · ${m.party}` : ""}</span><span className="text-[12px] text-muted">{dmy(m.mdate)}{["count", "add", "reduce"].includes(m.source) && m.ref ? ` · ${m.ref}` : ""}</span></span>
              <span className={`tnum shrink-0 font-bold ${m.qty < 0 ? "text-danger" : "text-ok"}`}>{m.qty > 0 ? "+" : ""}{num(m.qty)}</span>
            </div>
          )) : tab === "prices" ? (d.history.length === 0 ? <div className="py-6 text-center text-muted">No price changes yet.</div> : d.history.map((h, i) => (
            <div key={i} className="flex min-h-14 items-center justify-between gap-3 border-b border-[#F1F4F9]">
              <span className="flex min-w-0 flex-col"><span className="font-medium">{dmy(h.changed_on)}</span><span className="truncate text-[12px] text-muted">{h.note ?? ""}{h.changed_by ? ` · ${h.changed_by}` : ""}</span></span>
              <span className="flex flex-col items-end"><span className="tnum font-bold">{inr(h.sale_price)}</span>{h.purchase_price !== null ? <span className="tnum text-[12px] text-muted">cost {inr(h.purchase_price)}</span> : null}</span>
            </div>
          ))) : d.rates.length === 0 ? <div className="py-6 text-center text-muted">No party-specific rates yet.</div> : d.rates.map((r, i) => (
            <div key={i} className="flex min-h-12 items-center justify-between border-b border-[#F1F4F9]"><span className="font-medium">{r.name}</span><span className="tnum font-bold">{inr(r.sale_rate)}</span></div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2.5">
          <LinkBtn href={`${target.href}/edit`} variant="ghost">Edit name and units</LinkBtn>
          <LinkBtn href="/items/count" variant="ghost">Count all stock</LinkBtn>
          {d.owner ? <button type="button" onClick={async () => {
            if (!confirm(`Delete ${d.name}? If it was never used on a bill it is erased; otherwise it is removed from every list (old bills still show it).`)) return;
            const r = await deleteItems([d.id]);
            if (r.ok) { after(); onClose(); } else alert(r.error);
          }} className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-[#FECACA] bg-white px-4 text-[14px] font-semibold text-danger">Delete item</button> : null}
        </div>
      </div>
    </>
  );
}

function StockChange({ d, onSaved }: { d: ItemData; onSaved: () => void }) {
  const [dir, setDir] = useState<"add" | "reduce" | "set">("add");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const save = async () => {
    setBusy(true); setMsg(null);
    const r = dir === "set" ? await setStock({ itemId: d.id, qty }) : await quickAdjust({ itemId: d.id, qty, dir, note });
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: "Stock updated." } : { ok: false, text: r.error });
    if (r.ok) { setQty(""); setNote(""); onSaved(); }
  };
  return (
    <section className="flex flex-col gap-2.5">
      <h3 className="text-[14px] font-bold text-[#334155]">Change stock</h3>
      <Seg value={dir} onChange={setDir} options={[{ id: "add", label: "+ Add" }, { id: "reduce", label: "− Reduce" }, { id: "set", label: "Set to count" }]} />
      <div className="flex flex-wrap items-end gap-2.5">
        <Field label={dir === "set" ? `On the shelf (${d.unit})` : `Quantity (${d.unit})`} className="flex-[1_1_110px]"><input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} className={`${inp} text-right`} /></Field>
        {dir !== "set" ? <Field label="Reason" className="flex-[2_1_160px]"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Damage, found, sample" className={inp} /></Field> : null}
        <button type="button" disabled={busy} onClick={save} className="min-h-12 cursor-pointer rounded-xl border-0 bg-brand px-5 text-[15px] font-bold text-white disabled:opacity-60">{busy ? "Saving…" : "Save"}</button>
      </div>
      <Msg m={msg} />
    </section>
  );
}

function PriceEdit({ d, onSaved }: { d: ItemData; onSaved: () => void }) {
  const [sale, setSale] = useState(d.sale_price ? String(d.sale_price) : "");
  const [cost, setCost] = useState(d.purchase_price ? String(d.purchase_price) : "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const save = async () => {
    setBusy(true); setMsg(null);
    const r = await setItemPrices({ itemId: d.id, sale, cost: d.owner ? cost : null });
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: r.changed ? "Prices saved. New bills use them from now on." : "No change." } : { ok: false, text: r.error });
    if (r.ok) onSaved();
  };
  const empty = "border-[#FDBA74] bg-warn-bg";
  return (
    <section className="flex flex-col gap-2.5">
      <h3 className="text-[14px] font-bold text-[#334155]">Prices per {d.unit}</h3>
      <div className="flex flex-wrap items-end gap-2.5">
        <Field label="Sale rate" className="flex-[1_1_120px]"><input inputMode="decimal" value={sale} onChange={(e) => setSale(e.target.value)} placeholder="Add" className={`${inp} text-right ${sale ? "" : empty}`} /></Field>
        {d.owner ? <Field label="Cost price" className="flex-[1_1_120px]"><input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="Add" className={`${inp} text-right ${cost ? "" : empty}`} /></Field> : null}
        <button type="button" disabled={busy} onClick={save} className="min-h-12 cursor-pointer rounded-xl border border-brand bg-white px-5 text-[15px] font-bold text-brand disabled:opacity-60">{busy ? "Saving…" : "Save prices"}</button>
      </div>
      <Msg m={msg} />
    </section>
  );
}
