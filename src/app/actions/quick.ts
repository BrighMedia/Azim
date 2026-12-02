"use server";
import { revalidatePath } from "next/cache";
import { audit, sql } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { r2, todayIST } from "@/lib/format";

type R = { ok: true; id?: number } | { ok: false; error: string };
const MODES = ["cash", "upi", "cheque"] as const;
const amt = (v: unknown) => r2(Number(String(v ?? "0").replace(/,/g, "")) || 0);

/** Payment in (from a customer) or out (to a supplier), saved from a side panel without leaving the page. */
export async function recordPayment(input: { partyId: number; amount: number | string; mode: string; dir: "in" | "out"; note?: string; againstId?: number | null; date?: string }): Promise<R> {
  const s = await requireSession();
  const dir = input.dir === "out" ? "payment_out" : "payment_in";
  if (dir === "payment_out" && s.role !== "owner") return { ok: false, error: "Only the owner can record money paid out." };
  const amount = amt(input.amount);
  if (!input.partyId || amount <= 0) return { ok: false, error: "Enter an amount above zero." };
  const mode = (MODES as readonly string[]).includes(input.mode) ? input.mode : "cash";
  const date = input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : todayIST();
  let note = (input.note ?? "").trim();
  if (input.againstId) {
    const [b] = await sql<{ number: string | null }[]>`select number from transactions where id=${input.againstId} and party_id=${input.partyId}`;
    if (b) note = [`Against estimate ${b.number ?? input.againstId}`, note].filter(Boolean).join(" · ");
  }
  const id = await sql.begin(async (tx) => {
    const [{ n }] = await tx<{ n: string }[]>`select next_doc_number(${dir}::txn_kind) n`;
    const [row] = await tx<{ id: number }[]>`
      insert into transactions (kind, number, txn_date, party_id, total, paid, note, created_by)
      values (${dir}::txn_kind, ${n}, ${date}, ${input.partyId}, ${amount}, ${amount}, ${note || null}, ${s.name}) returning id`;
    await tx`insert into txn_payments (txn_id, mode, amount) values (${row.id}, ${mode}, ${amount})`;
    return row.id;
  });
  await audit(s.name, "create", dir, id, { amount, mode, against: input.againstId ?? null });
  revalidatePath("/", "layout");
  return { ok: true, id };
}

/** Add or reduce stock by hand (damage, found, sample). */
export async function quickAdjust(input: { itemId: number; qty: number | string; dir: "add" | "reduce"; note?: string }): Promise<R> {
  const s = await requireSession();
  const qty = Math.abs(Number(String(input.qty).replace(/,/g, "")) || 0);
  if (!input.itemId || qty <= 0) return { ok: false, error: "Enter a quantity above zero." };
  const signed = input.dir === "reduce" ? -qty : qty;
  await sql`insert into stock_adjustments (item_id, adj_date, qty, kind, note, created_by)
            values (${input.itemId}, ${todayIST()}, ${signed}, ${input.dir}, ${(input.note ?? "").trim() || null}, ${s.name})`;
  await audit(s.name, "adjust", "item", input.itemId, { qty: signed });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Set the stock to what is on the shelf; only the difference is stored. */
export async function setStock(input: { itemId: number; qty: number | string }): Promise<R> {
  const s = await requireSession();
  const target = Number(String(input.qty).replace(/,/g, ""));
  if (!input.itemId || !Number.isFinite(target)) return { ok: false, error: "Enter the quantity on the shelf." };
  const [cur] = await sql<{ stock: number }[]>`select stock from v_item_stock where item_id=${input.itemId}`;
  const diff = Math.round((target - (cur?.stock ?? 0)) * 1000) / 1000;
  if (Math.abs(diff) < 0.0005) return { ok: true };
  await sql`insert into stock_adjustments (item_id, adj_date, qty, kind, note, created_by) values (${input.itemId}, ${todayIST()}, ${diff}, 'count', 'Stock set by hand', ${s.name})`;
  await audit(s.name, "stock_count", "item", input.itemId, { diff });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Sale rate and cost price, edited in place. Cost prices are owner-only. */
export async function updatePrices(input: { itemId: number; sale?: number | string | null; cost?: number | string | null }): Promise<R> {
  const s = await requireSession();
  if (!input.itemId) return { ok: false, error: "No item." };
  if (input.cost !== undefined && input.cost !== null && s.role !== "owner") return { ok: false, error: "Only the owner can change cost prices." };
  if (input.sale !== undefined && input.sale !== null) await sql`update items set sale_price=${amt(input.sale)} where id=${input.itemId}`;
  if (input.cost !== undefined && input.cost !== null) await sql`update items set purchase_price=${amt(input.cost)} where id=${input.itemId}`;
  await audit(s.name, "update_prices", "item", input.itemId, { sale: input.sale ?? null, cost: input.cost ?? null });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Phone, address and credit limit, edited inside the party panel. */
export async function updatePartyQuick(input: { id: number; phone?: string; address?: string; creditLimit?: string | number | null }): Promise<R> {
  const s = await requireSession();
  const d = String(input.phone ?? "").replace(/\D/g, "");
  if (d && d.length < 10) return { ok: false, error: "A phone number needs 10 digits." };
  const cl = input.creditLimit === null || input.creditLimit === "" || input.creditLimit === undefined ? null : amt(input.creditLimit) || null;
  await sql`update parties set phone=${d ? d.slice(-10) : null}, address=${(input.address ?? "").trim() || null}, credit_limit=${cl} where id=${input.id}`;
  await audit(s.name, "update", "party", input.id);
  revalidatePath("/", "layout");
  return { ok: true };
}
