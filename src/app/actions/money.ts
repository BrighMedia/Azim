"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, sql } from "@/lib/db";
import { requireOwner, requireSession } from "@/lib/auth";
import { r2 } from "@/lib/format";

const MODES = ["cash", "upi", "cheque"];
const mode = (v: FormDataEntryValue | null) => (MODES.includes(String(v)) ? String(v) : "cash");
const money = (v: FormDataEntryValue | null) => r2(Number(String(v ?? "0").replace(/,/g, "")) || 0);

/** Payment received from a customer (in) or paid to a supplier (out). */
export async function savePayment(fd: FormData) {
  const s = await requireSession();
  const dir = fd.get("dir") === "out" ? "payment_out" : "payment_in";
  if (dir === "payment_out" && s.role !== "owner") redirect("/?denied=1");
  const partyId = Number(fd.get("party_id"));
  const amount = money(fd.get("amount"));
  const discount = money(fd.get("discount"));
  const date = String(fd.get("date"));
  if (!partyId || amount <= 0) redirect(`/payments/new?dir=${dir === "payment_out" ? "out" : "in"}&error=1`);
  const m = mode(fd.get("mode"));
  const id = await sql.begin(async (tx) => {
    const [{ n }] = await tx<{ n: string }[]>`select next_doc_number(${dir}::txn_kind) n`;
    const [row] = await tx<{ id: number }[]>`
      insert into transactions (kind, number, txn_date, party_id, total, paid, discount, note, created_by)
      values (${dir}::txn_kind, ${n}, ${date}, ${partyId}, ${amount}, ${amount}, ${discount}, ${String(fd.get("note") || "") || null}, ${s.name})
      returning id`;
    await tx`insert into txn_payments (txn_id, mode, amount) values (${row.id}, ${m}, ${amount})`;
    return row.id;
  });
  await audit(s.name, "create", dir, id, { amount, discount });
  revalidatePath("/", "layout");
  redirect(`/parties/${partyId}?saved=1`);
}

export async function saveExpense(fd: FormData) {
  const s = await requireOwner();
  const amount = money(fd.get("amount"));
  let categoryId = Number(fd.get("category_id")) || null;
  const newCat = String(fd.get("new_category") || "").trim();
  if (amount <= 0) redirect("/expenses/new?error=1");
  const id = await sql.begin(async (tx) => {
    if (newCat) {
      const [c] = await tx<{ id: number }[]>`insert into expense_categories (name) values (${newCat})
        on conflict (name) do update set name=excluded.name returning id`;
      categoryId = c.id;
    }
    const [{ n }] = await tx<{ n: string }[]>`select next_doc_number('expense'::txn_kind) n`;
    const [row] = await tx<{ id: number }[]>`
      insert into transactions (kind, number, txn_date, category_id, total, paid, note, created_by)
      values ('expense', ${n}, ${String(fd.get("date"))}, ${categoryId}, ${amount}, ${amount}, ${String(fd.get("note") || "") || null}, ${s.name})
      returning id`;
    await tx`insert into txn_payments (txn_id, mode, amount) values (${row.id}, ${mode(fd.get("mode"))}, ${amount})`;
    return row.id;
  });
  await audit(s.name, "create", "expense", id, { amount });
  revalidatePath("/", "layout");
  redirect("/expenses?saved=1");
}
