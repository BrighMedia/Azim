"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import PrintActions from "./PrintActions";
import { Chip, LinkBtn } from "./ui";
import type { ReceiptData } from "@/lib/billing";
import { saleStatus } from "@/lib/billing";
import { dmy, inr, inr2, KIND_LABEL, num } from "@/lib/format";
import { remindText, waLink } from "@/lib/whatsapp";

// Tap a recent estimate, party or item and its details open in a pop-up at once. What the list already knows
// shows immediately; the rest arrives a moment later and is remembered, so the second tap is instant.

type Kind = "bill" | "party" | "item";
export type Summary = { title: string; sub?: string; amount?: string; amountTone?: "due" | "ok" | "warn" | ""; chip?: string };
type Target = { kind: Kind; id: number; href: string; summary: Summary };

type BillData = { kind: string; status: string; due: number; phone: string | null; partyId: number | null; note: string | null; createdBy: string | null; balance: number; paid: number; total: number; r: ReceiptData };
type PartyData = { id: number; name: string; phone: string | null; address: string | null; credit_limit: number | null; balance: number; entries: number; ledger: { txn_id: number; txn_date: string; kind: string; number: string | null; note: string | null; effect: number }[]; shop: string; owner: boolean };
type ItemData = { id: number; name: string; unit: string; sale_price: number; purchase_price: number | null; min_stock: number; stock: number; moves: { mdate: string; qty: number; source: string; ref: string | null }[]; owner: boolean };

const TTL = 60_000;
const cache = new Map<string, { at: number; data: unknown }>();
const inflight = new Map<string, Promise<unknown>>();

function load(kind: Kind, id: number): Promise<unknown> {
  const key = `${kind}:${id}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return Promise.resolve(hit.data);
  const run = inflight.get(key);
  if (run) return run;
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

type Ctx = { open: (t: Target) => void };
const QuickCtx = createContext<Ctx | null>(null);

/** A normal link (so Ctrl-click and no-JavaScript still work) that opens the pop-up on a plain tap. */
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
      {target ? <Sheet key={`${target.kind}:${target.id}`} target={target} onClose={close} /> : null}
    </QuickCtx.Provider>
  );
}

function useData<T>(kind: Kind, id: number) {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null });
  useEffect(() => {
    let live = true;
    load(kind, id).then((d) => live && setState({ data: d as T, error: null })).catch((e: Error) => live && setState({ data: null, error: e.message }));
    return () => { live = false; };
  }, [kind, id]);
  return state;
}

function Sheet({ target, onClose }: { target: Target; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus(), []);
  const { summary: s } = target;
  const tone = s.amountTone === "due" ? "text-danger" : s.amountTone === "warn" ? "text-warn-ink" : "";
  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/45 md:items-center md:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={s.title} className="flex max-h-[90vh] w-full max-w-[600px] flex-col overflow-hidden rounded-t-[20px] bg-white shadow-2xl md:rounded-[20px]">
        <div className="flex items-start gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><h2 className="truncate text-[20px] font-bold tracking-tight">{s.title}</h2>{s.chip ? <Chip tone={s.amountTone === "due" ? "due" : s.amountTone === "warn" ? "warn" : "ok"}>{s.chip}</Chip> : null}</div>
            {s.sub ? <div className="truncate text-[13px] text-muted">{s.sub}</div> : null}
          </div>
          {s.amount ? <div className={`tnum shrink-0 text-[20px] font-bold ${tone}`}>{s.amount}</div> : null}
          <button ref={closeRef} onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[26px] leading-none text-muted hover:bg-[#F2EFE8]">×</button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {target.kind === "bill" ? <BillBody id={target.id} href={target.href} /> : target.kind === "party" ? <PartyBody id={target.id} href={target.href} /> : <ItemBody id={target.id} href={target.href} />}
        </div>
      </div>
    </div>
  );
}

const Skel = ({ rows = 3 }: { rows?: number }) => (
  <div className="animate-pulse space-y-2.5" aria-busy="true" aria-label="Loading">
    {Array.from({ length: rows }, (_, i) => <div key={i} className="h-5 rounded bg-[#EEEBE3]" style={{ width: `${90 - i * 12}%` }} />)}
  </div>
);
const Err = ({ msg, href }: { msg: string; href: string }) => (
  <div className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-[14px] text-danger">{msg} <Link href={href} className="font-semibold">Open the full page</Link></div>
);
const Row = ({ a, b, bold = false, tone = "" }: { a: ReactNode; b: ReactNode; bold?: boolean; tone?: string }) => (
  <div className={`flex justify-between gap-3 py-1 ${bold ? "font-semibold" : "text-[#4F4B43]"} ${tone}`}><span>{a}</span><span className="tnum">{b}</span></div>
);

function BillBody({ id, href }: { id: number; href: string }) {
  const { data: d, error } = useData<BillData>("bill", id);
  if (error) return <Err msg={error} href={href} />;
  if (!d) return <Skel rows={5} />;
  const { r } = d;
  const cancelled = d.status === "cancelled";
  const st = saleStatus(d.kind === "sale" ? d.due : d.balance, d.paid, d.balance);
  const phone = d.phone ? `91${d.phone.replace(/\D/g, "").slice(-10)}` : null;
  const text = `${r.shop.name}\n${r.title} ${r.number}, ${dmy(r.date)}\nTotal ${inr(d.total)}${d.paid ? `, received ${inr(d.paid)}` : ""}${d.balance > 0 ? `, balance ${inr(d.balance)}` : ""}\n${r.shop.footer ?? "Thank you."}`;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-[14px]">
        <span className="text-muted">{dmy(r.date)}</span>·
        {d.partyId ? <Link href={`/parties/${d.partyId}`} className="font-semibold">{r.partyName}</Link> : <span className="font-semibold">{r.partyName}</span>}
        {cancelled ? <Chip tone="due">Cancelled</Chip> : <Chip tone={st.tone}>{st.label}</Chip>}
      </div>
      <div className="overflow-hidden rounded-xl border border-line">
        {r.lines.map((l, i) => (
          <div key={i} className="flex items-start justify-between gap-3 border-b border-[#F2EFE8] px-3 py-2.5 last:border-0">
            <div className="min-w-0"><div className="font-semibold">{l.name}</div><div className="text-[13px] text-muted">{num(l.qty)} {l.unit} × {inr2(l.rate)}</div></div>
            <div className="tnum shrink-0 font-semibold">{inr2(l.amount)}</div>
          </div>
        ))}
        {r.lines.length === 0 ? <div className="px-3 py-3 text-muted">No items.</div> : null}
      </div>
      <div>
        {r.extraCharge ? <Row a={r.extraName || "Extra"} b={inr2(r.extraCharge)} /> : null}
        {r.roundOff ? <Row a="Round off" b={inr2(r.roundOff)} /> : null}
        <Row a="Total" b={inr2(r.total)} bold />
        {r.paid > 0 ? <Row a={`Received (${r.mode})`} b={inr2(r.paid)} /> : null}
        {d.kind === "sale" && d.due > 0.5 && !cancelled ? <Row a="Still unpaid" b={inr2(d.due)} bold tone="text-danger" /> : null}
        {d.note ? <div className="mt-1 text-[13px] text-muted">Note: {d.note}</div> : null}
      </div>
      {cancelled ? null : <PrintActions receipt={r} />}
      <div className="flex flex-wrap gap-2">
        {phone ? <a href={`https://wa.me/${phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-xl border border-brand bg-white px-5 font-semibold text-brand no-underline">Send on WhatsApp</a> : null}
        {!cancelled ? <LinkBtn href={`${href}/edit`} variant="ghost">Edit</LinkBtn> : null}
        <LinkBtn href={href} variant="ghost">Open full page</LinkBtn>
      </div>
    </div>
  );
}

function PartyBody({ id, href }: { id: number; href: string }) {
  const { data: d, error } = useData<PartyData>("party", id);
  if (error) return <Err msg={error} href={href} />;
  if (!d) return <Skel rows={5} />;
  const wa = d.phone && d.balance > 0.5 ? waLink(d.phone, remindText(d.shop, d.name, d.balance)) : null;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[13px] font-semibold text-muted">{d.balance > 0.5 ? "Owes you" : d.balance < -0.5 ? "You owe" : "Balance"}</div>
          <div className={`tnum text-[30px] font-bold tracking-tight ${d.balance > 0.5 ? "text-danger" : ""}`}>{inr(Math.abs(d.balance))}</div>
        </div>
        <div className="text-right text-[13px] text-muted">{d.phone ? <a href={`tel:${d.phone}`} className="font-semibold">{d.phone}</a> : "No phone number"}{d.address ? <div>{d.address}</div> : null}</div>
      </div>
      {d.credit_limit && d.balance > d.credit_limit ? <Chip tone="due">Over credit limit {inr(d.credit_limit)}</Chip> : null}
      <div>
        <div className="mb-1 text-[13px] font-semibold text-muted">Latest entries{d.entries > d.ledger.length ? ` (${d.ledger.length} of ${d.entries})` : ""}</div>
        <div className="overflow-hidden rounded-xl border border-line">
          {d.ledger.map((l) => (
            <div key={l.txn_id} className="flex items-center justify-between gap-3 border-b border-[#F2EFE8] px-3 py-2.5 last:border-0">
              <div className="min-w-0"><div className="font-medium">{l.note?.startsWith("Balance set from owner sheet") ? "Balance correction" : `${KIND_LABEL[l.kind] ?? l.kind} ${l.number ?? ""}`}</div><div className="text-[13px] text-muted">{dmy(l.txn_date)}</div></div>
              <div className={`tnum shrink-0 font-semibold ${l.effect > 0 ? "text-danger" : "text-brand"}`}>{l.effect > 0 ? "+" : "−"}{inr(Math.abs(l.effect))}</div>
            </div>
          ))}
          {d.ledger.length === 0 ? <div className="px-3 py-3 text-muted">No entries yet.</div> : null}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <LinkBtn href={`/payments/new?dir=in&party=${id}`}>Payment received</LinkBtn>
        <LinkBtn href={`/sales/new?party=${id}`} variant="outline">New estimate</LinkBtn>
        {wa ? <a href={wa} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-xl border border-brand bg-white px-5 font-semibold text-brand no-underline">WhatsApp reminder</a> : null}
        <LinkBtn href={`/statement/${id}`} variant="ghost" target="_blank">Statement</LinkBtn>
        <LinkBtn href={href} variant="ghost">Open full page</LinkBtn>
      </div>
    </div>
  );
}

const SRC: Record<string, string> = { sale: "Sale", purchase: "Purchase", sale_return: "Sale return", purchase_return: "Purchase return", opening: "Opening stock", add: "Stock added", reduce: "Stock reduced", count: "Stock count" };

function ItemBody({ id, href }: { id: number; href: string }) {
  const { data: d, error } = useData<ItemData>("item", id);
  if (error) return <Err msg={error} href={href} />;
  if (!d) return <Skel rows={5} />;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[13px] font-semibold text-muted">In stock now</div>
          <div className={`tnum text-[30px] font-bold tracking-tight ${d.stock < 0 ? "text-danger" : ""}`}>{num(d.stock)} {d.unit}</div>
        </div>
        <div className="text-right text-[13px] text-muted">Sale {inr(d.sale_price)} per {d.unit}{d.purchase_price !== null ? <div>Purchase {inr(d.purchase_price)}</div> : null}</div>
      </div>
      {d.stock < 0 ? <div className="rounded-xl border border-warn-line bg-warn-bg px-4 py-2.5 text-[13px] text-warn-ink">Below zero: a purchase is missing or a count is needed.</div> : null}
      <div>
        <div className="mb-1 text-[13px] font-semibold text-muted">Latest movements</div>
        <div className="overflow-hidden rounded-xl border border-line">
          {d.moves.map((m, i) => (
            <div key={i} className="flex items-center justify-between gap-3 border-b border-[#F2EFE8] px-3 py-2.5 last:border-0">
              <div className="min-w-0"><div className="font-medium">{SRC[m.source] ?? m.source} {m.ref ?? ""}</div><div className="text-[13px] text-muted">{dmy(m.mdate)}</div></div>
              <div className={`tnum shrink-0 font-semibold ${m.qty < 0 ? "text-danger" : "text-brand"}`}>{m.qty > 0 ? "+" : ""}{num(m.qty)}</div>
            </div>
          ))}
          {d.moves.length === 0 ? <div className="px-3 py-3 text-muted">Nothing yet.</div> : null}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <LinkBtn href={href}>Adjust stock</LinkBtn>
        <LinkBtn href="/items/count" variant="outline">Count stock</LinkBtn>
        <LinkBtn href={`${href}/edit`} variant="ghost">Edit</LinkBtn>
      </div>
    </div>
  );
}
