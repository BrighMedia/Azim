"use server";
import { revalidatePath } from "next/cache";
import type postgres from "postgres";
import { audit, sql } from "@/lib/db";
import { requireOwner, requireSession } from "@/lib/auth";
import { r2, todayIST } from "@/lib/format";

type R = { ok: true; changed: number } | { ok: false; error: string };
type Tx = postgres.TransactionSql;
const num = (v: unknown) => { const n = Number(String(v ?? "").replace(/,/g, "").trim()); return Number.isFinite(n) ? n : NaN; };

/**
 * Change an item's prices and keep the history. A new sale rate also stamps price_updated_at, so from now on new bills
 * fill in the new rate instead of a party's older remembered rate. Bills already made never change.
 */
async function setPrices(tx: Tx, itemId: number, sale: number | null, cost: number | null, by: string, note: string): Promise<boolean> {
  const [cur] = await tx<{ sale_price: number; purchase_price: number }[]>`select sale_price, purchase_price from items where id=${itemId} for update`;
  if (!cur) return false;
  const newSale = sale === null ? cur.sale_price : r2(sale);
  const newCost = cost === null ? cur.purchase_price : r2(cost);
  if (newSale === Number(cur.sale_price) && newCost === Number(cur.purchase_price)) return false;
  await tx`update items set sale_price=${newSale}, purchase_price=${newCost},
           price_updated_at = case when ${newSale} <> sale_price then now() else price_updated_at end where id=${itemId}`;
  await tx`insert into item_price_history (item_id, sale_price, purchase_price, changed_by, note) values (${itemId}, ${newSale}, ${newCost}, ${by}, ${note})`;
  return true;
}

/** Save everything changed in the Stock "Edit list": prices, stock on the shelf, hidden or shown. */
export async function saveStockEdits(rows: { id: number; sale?: string; cost?: string; stock?: string; hidden?: boolean }[]): Promise<R> {
  const s = await requireSession();
  const owner = s.role === "owner";
  let changed = 0;
  for (const r of rows) {
    for (const [k, v] of [["sale", r.sale], ["cost", r.cost], ["stock", r.stock]] as const) {
      if (v !== undefined && v.trim() !== "" && Number.isNaN(num(v))) return { ok: false, error: `“${v}” is not a number (${k}).` };
    }
  }
  if (!owner && rows.some((r) => r.cost !== undefined || r.hidden !== undefined)) return { ok: false, error: "Only the owner can change cost prices or hide items." };
  await sql.begin(async (tx) => {
    for (const r of rows) {
      if (r.sale !== undefined || r.cost !== undefined) {
        const sale = r.sale !== undefined && r.sale.trim() !== "" ? num(r.sale) : r.sale !== undefined ? 0 : null;
        const cost = r.cost !== undefined && r.cost.trim() !== "" ? num(r.cost) : r.cost !== undefined ? 0 : null;
        if (await setPrices(tx, r.id, sale, cost, s.name, "Edited in the stock list")) changed++;
      }
      if (r.stock !== undefined && r.stock.trim() !== "") {
        const [cur] = await tx<{ stock: number }[]>`select stock from v_item_stock where item_id=${r.id}`;
        const diff = Math.round((num(r.stock) - (cur?.stock ?? 0)) * 1000) / 1000;
        if (Math.abs(diff) >= 0.0005) {
          await tx`insert into stock_adjustments (item_id, adj_date, qty, kind, note, created_by) values (${r.id}, ${todayIST()}, ${diff}, 'count', 'Set in the stock list', ${s.name})`;
          changed++;
        }
      }
      if (r.hidden !== undefined) {
        const [h] = await tx<{ id: number }[]>`update items set active=${!r.hidden} where id=${r.id} and active = ${r.hidden} returning id`;
        if (h) changed++;
      }
    }
  });
  await audit(s.name, "stock_list_edit", "item", "many", { rows: rows.length, changed });
  revalidatePath("/", "layout");
  return { ok: true, changed };
}

/** The weekly rate list: new sale rates (and costs) for many items at once. */
export async function saveRates(rows: { id: number; sale: string; cost?: string }[], note?: string): Promise<R> {
  const s = await requireOwner();
  for (const r of rows) if (r.sale.trim() !== "" && Number.isNaN(num(r.sale))) return { ok: false, error: `“${r.sale}” is not a number.` };
  let changed = 0;
  await sql.begin(async (tx) => {
    for (const r of rows) {
      const sale = r.sale.trim() === "" ? null : num(r.sale);
      const cost = r.cost === undefined || r.cost.trim() === "" ? null : num(r.cost);
      if (await setPrices(tx, r.id, sale, cost, s.name, (note ?? "").trim() || `Rate list ${todayIST()}`)) changed++;
    }
  });
  await audit(s.name, "rate_list", "item", "many", { changed });
  revalidatePath("/", "layout");
  return { ok: true, changed };
}

/** Hide every item with no stock and no sale or purchase in the last `days` days. History stays; they can be shown again. */
export async function hideUnused(days = 90): Promise<R> {
  const s = await requireOwner();
  const rows = await sql<{ id: number }[]>`
    update items i set active=false
    where i.active and not exists (select 1 from v_item_stock st where st.item_id=i.id and abs(st.stock) > 0.0005)
      and not exists (select 1 from txn_lines l join transactions t on t.id=l.txn_id
                      where l.item_id=i.id and t.status<>'cancelled' and t.txn_date >= current_date - ${days}::int)
    returning i.id`;
  await audit(s.name, "hide_unused", "item", "many", { hidden: rows.length });
  revalidatePath("/", "layout");
  return { ok: true, changed: rows.length };
}

/** One item: sale rate and cost price, from the item panel. */
export async function setItemPrices(input: { itemId: number; sale?: string | number | null; cost?: string | number | null }): Promise<R> {
  const s = await requireSession();
  if (input.cost !== undefined && input.cost !== null && s.role !== "owner") return { ok: false, error: "Only the owner can change cost prices." };
  const sale = input.sale === undefined || input.sale === null || String(input.sale).trim() === "" ? null : num(input.sale);
  const cost = input.cost === undefined || input.cost === null || String(input.cost).trim() === "" ? null : num(input.cost);
  if ((sale !== null && Number.isNaN(sale)) || (cost !== null && Number.isNaN(cost))) return { ok: false, error: "Enter numbers only." };
  let changed = 0;
  await sql.begin(async (tx) => { if (await setPrices(tx, input.itemId, sale, cost, s.name, "Edited in the item panel")) changed = 1; });
  revalidatePath("/", "layout");
  return { ok: true, changed };
}

/**
 * Delete items. An item never used on any bill or stock entry is erased for good. One that appears on old bills cannot be
 * erased without changing those bills, so it is removed from every list and from billing instead (old bills keep showing it).
 */
async function deleteIds(tx: Tx, ids: number[]): Promise<{ deleted: number; removed: number }> {
  let deleted = 0, removed = 0;
  for (const id of ids) {
    const [{ used }] = await tx<{ used: boolean }[]>`
      select exists (select 1 from txn_lines where item_id=${id}) or exists (select 1 from stock_adjustments where item_id=${id}) used`;
    if (used) {
      const [r] = await tx<{ id: number }[]>`update items set active=false where id=${id} and active returning id`;
      if (r) removed++;
    } else {
      await tx`delete from party_item_rates where item_id=${id}`;
      await tx`delete from item_price_history where item_id=${id}`;
      const [r] = await tx<{ id: number }[]>`delete from items where id=${id} returning id`;
      if (r) deleted++;
    }
  }
  return { deleted, removed };
}

export async function deleteItems(ids: number[]): Promise<{ ok: true; deleted: number; removed: number } | { ok: false; error: string }> {
  const s = await requireOwner();
  const clean = [...new Set(ids.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  if (!clean.length) return { ok: false, error: "Nothing chosen." };
  const res = await sql.begin((tx) => deleteIds(tx, clean));
  await audit(s.name, "delete_items", "item", clean.join(","), res);
  revalidatePath("/", "layout");
  return { ok: true, ...res };
}

/** Items with no stock and no sale, purchase or stock entry in the last `days` days, for the "Delete unused" preview. */
export async function unusedItems(days = 90): Promise<{ id: number; name: string; used: boolean }[]> {
  await requireOwner();
  return sql<{ id: number; name: string; used: boolean }[]>`
    select i.id, i.name, exists (select 1 from txn_lines where item_id=i.id) or exists (select 1 from stock_adjustments where item_id=i.id) used
    from items i
    where i.active and not exists (select 1 from v_item_stock st where st.item_id=i.id and abs(st.stock) > 0.0005)
      and not exists (select 1 from txn_lines l join transactions t on t.id=l.txn_id where l.item_id=i.id and t.status<>'cancelled' and t.txn_date >= current_date - ${days}::int)
      and not exists (select 1 from stock_adjustments a where a.item_id=i.id and a.adj_date >= current_date - ${days}::int)
    order by i.name`;
}

/** Bring removed items back into lists and billing. */
export async function restoreItems(ids: number[]): Promise<R> {
  const s = await requireOwner();
  const rows = await sql<{ id: number }[]>`update items set active=true where id in ${sql(ids.map(Number))} and not active returning id`;
  await audit(s.name, "restore_items", "item", ids.join(","));
  revalidatePath("/", "layout");
  return { ok: true, changed: rows.length };
}
