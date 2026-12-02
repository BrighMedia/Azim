"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { QuickLink } from "./QuickView";
import { Btn, Chip, Icon } from "./ui";
import { dmy, inr, num } from "@/lib/format";
import { deleteItems, restoreItems, saveStockEdits, unusedItems } from "@/app/actions/stock";

export type StockRow = {
  id: number; name: string; unit: string; alt_unit: string | null; alt_factor: number | null; sale_price: number; purchase_price: number;
  min_stock: number; stock: number; item_type: string; hidden: boolean; last_sold: string | null;
};
type Draft = { sale?: string; cost?: string; stock?: string; del?: boolean };
type Filter = "all" | "instock" | "below" | "noprice" | "hidden";

/** The Stock list. Search filters as you type. "Edit list" turns every row into boxes: prices, stock on the shelf, hide. */
export default function StockTable({ rows, owner, startEditing }: { rows: StockRow[]; owner: boolean; startEditing: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState(startEditing);
  const [draft, setDraft] = useState<Record<number, Draft>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [unused, setUnused] = useState<{ id: number; name: string; used: boolean }[] | null>(null);
  const [pick, setPick] = useState<Set<number>>(new Set());

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "hidden" ? !r.hidden : r.hidden) return false;
      if (t && !r.name.toLowerCase().includes(t)) return false;
      if (filter === "instock") return r.stock > 0.0005;
      if (filter === "below") return r.stock < -0.0005;
      if (filter === "noprice") return r.item_type === "product" && (!(r.sale_price > 0) || (owner && !(r.purchase_price > 0)));
      return true;
    }).sort((a, b) => (filter === "all" ? Number(b.stock > 0.0005) - Number(a.stock > 0.0005) || a.name.localeCompare(b.name) : a.name.localeCompare(b.name)));
  }, [rows, q, filter, owner]);

  const counts = useMemo(() => ({
    all: rows.filter((r) => !r.hidden).length,
    instock: rows.filter((r) => !r.hidden && r.stock > 0.0005).length,
    below: rows.filter((r) => !r.hidden && r.stock < -0.0005).length,
    noprice: rows.filter((r) => !r.hidden && r.item_type === "product" && (!(r.sale_price > 0) || (owner && !(r.purchase_price > 0)))).length,
    hidden: rows.filter((r) => r.hidden).length,
  }), [rows, owner]);

  const set = (id: number, patch: Draft) => setDraft((d) => ({ ...d, [id]: { ...d[id], ...patch } }));
  const dirty = Object.keys(draft).length;

  async function saveAll() {
    const entries = Object.entries(draft).map(([id, d]) => ({ id: Number(id), ...d }));
    const dels = entries.filter((e) => e.del).map((e) => e.id);
    if (dels.length && !confirm(`Delete ${dels.length} item${dels.length === 1 ? "" : "s"}? Items never used on a bill are erased; items on old bills are removed from every list (old bills still show them).`)) return;
    setBusy(true); setMsg(null);
    const edits = entries.filter((e) => !e.del && (e.sale !== undefined || e.cost !== undefined || e.stock !== undefined)).map(({ del: _d, ...e }) => e);
    const r = edits.length ? await saveStockEdits(edits) : { ok: true as const, changed: 0 };
    const d = dels.length ? await deleteItems(dels) : { ok: true as const, deleted: 0, removed: 0 };
    setBusy(false);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    if (!d.ok) { setMsg({ ok: false, text: d.error }); return; }
    const parts = [r.changed ? `${r.changed} change${r.changed === 1 ? "" : "s"} saved` : "", d.deleted ? `${d.deleted} deleted` : "", d.removed ? `${d.removed} removed from lists (on old bills)` : ""].filter(Boolean);
    setMsg({ ok: true, text: parts.length ? `${parts.join(", ")}.` : "Nothing had changed." });
    setDraft({}); setEditing(false); router.refresh();
  }
  async function openUnused() {
    setBusy(true);
    const list = await unusedItems(90);
    setBusy(false);
    setUnused(list); setPick(new Set(list.map((i) => i.id)));
  }
  async function deleteUnused() {
    setBusy(true);
    const d = await deleteItems([...pick]);
    setBusy(false); setUnused(null);
    setMsg(d.ok ? { ok: true, text: `${d.deleted} items deleted${d.removed ? `, ${d.removed} removed from lists (they appear on old bills)` : ""}. See the Removed tab to bring any back.` } : { ok: false, text: d.error });
    router.refresh();
  }
  async function restore(id: number) {
    await restoreItems([id]);
    router.refresh();
  }

  const tabs: { id: Filter; label: string }[] = [
    { id: "all", label: `All ${counts.all}` }, { id: "instock", label: `In stock ${counts.instock}` }, { id: "below", label: `Below zero ${counts.below}` },
    { id: "noprice", label: `Price missing ${counts.noprice}` }, ...(owner ? [{ id: "hidden" as Filter, label: `Removed ${counts.hidden}` }] : []),
  ];
  const cell = "h-11 w-full rounded-[10px] border px-2.5 text-right text-[14px] text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

  return (
    <div className="flex flex-col gap-4">
      <div className="card-shadow flex flex-col gap-3 rounded-[18px] border border-line bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex h-12 min-w-[220px] flex-[1_1_280px] items-center gap-2 rounded-xl border border-[#D8DEE8] bg-white px-3.5 text-muted focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20">
            <Icon name="search" size={17} /><span className="sr-only">Search items</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type an item name" className="min-w-0 flex-1 border-0 bg-transparent text-[15px] text-ink outline-none" />
          </label>
          {editing ? (
            <>
              <Btn type="button" variant="money" disabled={busy || !dirty} onClick={saveAll} className="min-h-12">{busy ? "Saving…" : `Save all changes${dirty ? ` (${dirty})` : ""}`}</Btn>
              <Btn type="button" variant="ghost" disabled={busy} onClick={() => { setDraft({}); setEditing(false); setMsg(null); }} className="min-h-12">Cancel</Btn>
            </>
          ) : (
            <>
              <Btn type="button" variant="outline" onClick={() => setEditing(true)} className="min-h-12"><Icon name="edit" size={16} />Edit list</Btn>
              {owner ? <Btn type="button" variant="danger" disabled={busy} onClick={openUnused} className="min-h-12"><Icon name="x" size={16} />Delete unused items</Btn> : null}
            </>
          )}
        </div>
        <div role="tablist" className="flex flex-wrap gap-1 rounded-xl bg-[#E9EEF5] p-1 sm:self-start">
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={filter === t.id} type="button" onClick={() => setFilter(t.id)}
              className={`min-h-10 cursor-pointer rounded-[9px] border-0 px-3.5 text-[14px] ${filter === t.id ? "bg-white font-semibold text-ink" : "bg-transparent font-medium text-[#475569]"}`}>{t.label}</button>
          ))}
        </div>
        {editing ? <p className="text-[13px] text-muted">Type new prices or the stock on the shelf in any row, tick Delete for items you no longer sell, then press <b>Save all changes</b>. Bills already made never change.</p> : null}
        {msg ? <div role="status" className={`rounded-xl px-3 py-2 text-[13px] font-medium ${msg.ok ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger"}`}>{msg.text}</div> : null}
      </div>

      <div className="card-shadow overflow-x-auto rounded-[18px] border border-line bg-white">
        <div className={editing ? "min-w-[760px]" : "min-w-[600px]"}>
          <div className={`grid gap-3 border-b border-line px-4 py-3 text-[12px] font-semibold text-muted ${editing ? (owner ? "grid-cols-[minmax(0,1fr)_120px_110px_110px_70px]" : "grid-cols-[minmax(0,1fr)_120px_110px]") : (owner ? "grid-cols-[minmax(0,1fr)_140px_110px_110px]" : "grid-cols-[minmax(0,1fr)_140px_110px]")}`}>
            <span>Item</span><span className="text-right">{editing ? "Stock on shelf" : "In stock"}</span><span className="text-right">Sale rate</span>{owner ? <span className="text-right">Cost price</span> : null}{editing && owner ? <span className="text-center">Delete</span> : null}
          </div>
          {list.map((r) => {
            const d = draft[r.id] ?? {};
            const changed = (k: keyof Draft) => d[k] !== undefined;
            const svc = r.item_type === "service";
            return editing ? (
              <div key={r.id} className={`grid items-center gap-3 border-b border-[#F1F4F9] px-4 py-2 ${owner ? "grid-cols-[minmax(0,1fr)_120px_110px_110px_70px]" : "grid-cols-[minmax(0,1fr)_120px_110px]"} ${d.del ? "bg-danger-soft opacity-60 line-through" : ""}`}>
                <span className="flex min-w-0 flex-col"><span className="truncate text-[15px] font-semibold">{r.name}</span><span className="text-[12px] text-muted">{svc ? "Service" : `${num(r.stock)} ${r.unit} now`}{r.last_sold ? ` · sold ${dmy(r.last_sold)}` : ""}</span></span>
                {svc ? <span /> : <input inputMode="decimal" aria-label={`Stock of ${r.name}`} placeholder={num(r.stock)} value={d.stock ?? ""} onChange={(e) => set(r.id, { stock: e.target.value })} className={`${cell} ${changed("stock") ? "border-brand bg-brand-soft" : "border-[#D8DEE8]"}`} />}
                <input inputMode="decimal" aria-label={`Sale rate of ${r.name}`} value={d.sale ?? (r.sale_price ? String(r.sale_price) : "")} placeholder="Add" onChange={(e) => set(r.id, { sale: e.target.value })}
                  className={`${cell} ${changed("sale") ? "border-brand bg-brand-soft" : r.sale_price ? "border-[#D8DEE8]" : "border-[#FDBA74] bg-warn-bg"}`} />
                {owner ? <input inputMode="decimal" aria-label={`Cost price of ${r.name}`} value={d.cost ?? (r.purchase_price ? String(r.purchase_price) : "")} placeholder="Add" onChange={(e) => set(r.id, { cost: e.target.value })}
                  className={`${cell} ${changed("cost") ? "border-brand bg-brand-soft" : r.purchase_price ? "border-[#D8DEE8]" : "border-[#FDBA74] bg-warn-bg"}`} /> : null}
                {owner ? <label className="flex justify-center"><input type="checkbox" aria-label={`Delete ${r.name}`} checked={!!d.del} onChange={(e) => set(r.id, { del: e.target.checked })} className="size-5 accent-[#B91C1C]" /></label> : null}
              </div>
            ) : r.hidden ? (
              <div key={r.id} className="flex min-h-14 items-center justify-between gap-3 border-b border-[#F1F4F9] px-4 py-2">
                <span className="flex min-w-0 flex-col"><span className="truncate text-[15px] font-semibold">{r.name}</span><span className="text-[12px] text-muted">Removed from lists{r.last_sold ? ` · last sold ${dmy(r.last_sold)}` : ""}</span></span>
                <Btn type="button" variant="outline" onClick={() => restore(r.id)}>Bring back</Btn>
              </div>
            ) : (
              <QuickLink key={r.id} kind="item" id={r.id} href={`/items/${r.id}`} summary={{ title: r.name, sub: `Sale ${inr(r.sale_price)} per ${r.unit}`, amount: svc ? "" : `${num(r.stock)} ${r.unit}`, amountTone: r.stock < 0 ? "due" : "" }}
                className={`grid items-center gap-3 border-b border-[#F1F4F9] px-4 py-3 text-ink no-underline hover:bg-[#F8FAFC] ${owner ? "grid-cols-[minmax(0,1fr)_140px_110px_110px]" : "grid-cols-[minmax(0,1fr)_140px_110px]"}`}>
                <span className="flex min-w-0 items-center gap-2"><span className="truncate text-[15px] font-semibold">{r.name}</span>{svc ? <Chip>Service</Chip> : null}{r.hidden ? <Chip tone="warn">Removed</Chip> : null}</span>
                <span className={`tnum text-right text-[15px] font-bold ${r.stock < -0.0005 ? "text-danger" : r.stock > 0.0005 ? "text-ink" : "text-muted"}`}>
                  {svc ? "" : `${num(r.stock)} ${r.unit}`}
                  {!svc && r.alt_unit && r.alt_factor ? <span className="block text-[11px] font-medium text-muted">{num(Math.round((r.stock / Number(r.alt_factor)) * 100) / 100)} {r.alt_unit}</span> : null}
                </span>
                <span className={`tnum text-right text-[14px] ${r.sale_price ? "" : "font-semibold text-buy"}`}>{r.sale_price ? inr(r.sale_price) : "Add"}</span>
                {owner ? <span className={`tnum text-right text-[14px] ${r.purchase_price ? "" : "font-semibold text-buy"}`}>{r.purchase_price ? inr(r.purchase_price) : "Add"}</span> : null}
              </QuickLink>
            );
          })}
          {list.length === 0 ? <div className="px-4 py-10 text-center text-muted">No items match.</div> : null}
        </div>
      </div>

      {unused ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(15,23,42,0.45)] md:items-center md:p-6" onMouseDown={(e) => e.target === e.currentTarget && setUnused(null)}>
          <div role="dialog" aria-modal="true" aria-label="Delete unused items" className="flex max-h-[88vh] w-full max-w-[560px] flex-col overflow-hidden rounded-t-[20px] bg-white md:rounded-[20px]">
            <div className="border-b border-line px-5 py-4">
              <h2 className="text-[19px] font-extrabold">Delete unused items</h2>
              <p className="mt-1 text-[13px] text-muted">No stock and nothing sold, bought or counted in the last 90 days. Untick anything you still sell. Items never used are erased; items on old bills are removed from every list (old bills still show them, and you can bring them back).</p>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5">
              {unused.length === 0 ? <div className="py-10 text-center text-muted">No unused items. The list is already clean.</div> : unused.map((u) => (
                <label key={u.id} className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-[#F1F4F9]">
                  <input type="checkbox" checked={pick.has(u.id)} onChange={() => setPick((p) => { const n = new Set(p); if (n.has(u.id)) n.delete(u.id); else n.add(u.id); return n; })} className="size-5 accent-[#B91C1C]" />
                  <span className="flex-1 font-medium">{u.name}</span>
                  <span className="text-[12px] text-muted">{u.used ? "on old bills: remove" : "never used: erase"}</span>
                </label>
              ))}
            </div>
            <div className="flex flex-wrap gap-2.5 border-t border-line px-5 py-4">
              <Btn type="button" variant="danger" disabled={busy || !pick.size} onClick={deleteUnused} className="min-h-12 flex-1">{busy ? "Deleting…" : `Delete ${pick.size} item${pick.size === 1 ? "" : "s"}`}</Btn>
              <Btn type="button" variant="ghost" onClick={() => setUnused(null)} className="min-h-12">Cancel</Btn>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
