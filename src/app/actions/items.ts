"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, sql } from "@/lib/db";
import { requireOwner, requireSession } from "@/lib/auth";
import { r2, todayIST } from "@/lib/format";

const txt = (v: FormDataEntryValue | null) => (String(v ?? "").trim() || null);
const n = (v: FormDataEntryValue | null) => Number(String(v ?? "0").replace(/,/g, "")) || 0;

export async function saveItem(fd: FormData) {
  const s = await requireSession();
  const id = Number(fd.get("id")) || 0;
  const name = txt(fd.get("name"));
  if (!name) redirect(id ? `/items/${id}/edit?error=1` : "/items/new?error=1");
  const vals = { name, code: txt(fd.get("code")), unit: txt(fd.get("unit")) ?? "Pcs", sale_price: n(fd.get("sale_price")), purchase_price: n(fd.get("purchase_price")),
    min_stock: n(fd.get("min_stock")), item_type: fd.get("item_type") === "service" ? "service" : "product", active: fd.get("active") !== "off", note: txt(fd.get("note")) };
  const altUnit = txt(fd.get("alt_unit"));
  const convN = n(fd.get("conv_n"));
  const altFactor = altUnit && altUnit !== vals.unit && convN > 0 ? (fd.get("conv_dir") === "alt_has" ? convN : 1 / convN) : null;
  const all = { ...vals, alt_unit: altFactor ? altUnit : null, alt_factor: altFactor };
  let iid = id;
  if (id) {
    const [cur] = await sql<{ sale_price: number; purchase_price: number }[]>`select sale_price, purchase_price from items where id=${id}`;
    const priceChanged = cur && (Number(cur.sale_price) !== vals.sale_price || Number(cur.purchase_price) !== vals.purchase_price);
    await sql`update items set ${sql(all)} ${cur && Number(cur.sale_price) !== vals.sale_price ? sql`, price_updated_at = now()` : sql``} where id=${id}`;
    if (priceChanged) await sql`insert into item_price_history (item_id, sale_price, purchase_price, changed_by, note) values (${id}, ${vals.sale_price}, ${vals.purchase_price}, ${s.name}, 'Edited on the item page')`;
  } else {
    [{ id: iid }] = await sql<{ id: number }[]>`insert into items ${sql(all)} returning id`;
    await sql`insert into item_price_history (item_id, sale_price, purchase_price, changed_by, note) values (${iid}, ${vals.sale_price}, ${vals.purchase_price}, ${s.name}, 'New item')`;
    const open = n(fd.get("opening"));
    if (open) await sql`insert into stock_adjustments (item_id, adj_date, qty, kind, created_by) values (${iid}, ${todayIST()}, ${open}, 'opening', ${s.name})`;
  }
  await audit(s.name, id ? "update" : "create", "item", iid);
  revalidatePath("/", "layout");
  redirect(`/items/${iid}`);
}

export async function adjustStock(fd: FormData) {
  const s = await requireSession();
  const id = Number(fd.get("item_id"));
  const qty = n(fd.get("qty"));
  const dirn = fd.get("dir") === "reduce" ? -1 : 1;
  if (!id || qty <= 0) redirect(`/items/${id}?error=1`);
  await sql`insert into stock_adjustments (item_id, adj_date, qty, kind, note, created_by)
            values (${id}, ${String(fd.get("date") || todayIST())}, ${dirn * qty}, ${dirn > 0 ? "add" : "reduce"}, ${txt(fd.get("note"))}, ${s.name})`;
  await audit(s.name, "adjust", "item", id, { qty: dirn * qty });
  revalidatePath("/", "layout");
  redirect(`/items/${id}?saved=1`);
}

/** Physical stock count: store only the difference so the books match the shelf. */
export async function saveCount(fd: FormData) {
  const s = await requireSession();
  const date = todayIST();
  const counted = [...fd.entries()].filter(([k, v]) => k.startsWith("c_") && String(v).trim() !== "");
  const ids = counted.map(([k]) => Number(k.slice(2)));
  if (!ids.length) redirect("/items/count?none=1");
  const stock = await sql<{ item_id: number; stock: number }[]>`select item_id, stock from v_item_stock where item_id in ${sql(ids)}`;
  const cur = new Map(stock.map((r) => [r.item_id, r.stock]));
  let changed = 0;
  await sql.begin(async (tx) => {
    for (const [k, v] of counted) {
      const id = Number(k.slice(2));
      const diff = r2(n(v) - (cur.get(id) ?? 0));
      if (Math.abs(diff) < 0.0005) continue;
      await tx`insert into stock_adjustments (item_id, adj_date, qty, kind, note, created_by) values (${id}, ${date}, ${diff}, 'count', 'Physical stock count', ${s.name})`;
      changed++;
    }
  });
  await audit(s.name, "stock_count", "item", "many", { items: counted.length, changed });
  revalidatePath("/", "layout");
  redirect(`/items/count?done=${changed}`);
}

/** Merge a duplicate item into the one you keep. Bills, rates and stock history all move across. */
export async function mergeItems(fd: FormData) {
  const s = await requireOwner();
  const from = Number(fd.get("from"));
  const to = Number(fd.get("to"));
  if (!from || !to || from === to) redirect("/items/cleanup?error=1");
  await sql.begin(async (tx) => {
    await tx`update txn_lines set item_id=${to} where item_id=${from}`;
    await tx`update stock_adjustments set item_id=${to} where item_id=${from}`;
    await tx`delete from party_item_rates r where r.item_id=${from} and exists (select 1 from party_item_rates k where k.party_id=r.party_id and k.item_id=${to})`;
    await tx`update party_item_rates set item_id=${to} where item_id=${from}`;
    await tx`update items set active=false, name = name || ' (merged)' where id=${from}`;
  });
  await audit(s.name, "merge", "item", from, { into: to });
  revalidatePath("/", "layout");
  redirect("/items/cleanup?merged=1");
}

export async function archiveItem(fd: FormData) {
  const s = await requireOwner();
  const id = Number(fd.get("id"));
  await sql`update items set active=false where id=${id}`;
  await audit(s.name, "archive", "item", id);
  revalidatePath("/", "layout");
  redirect("/items/cleanup?archived=1");
}

/** Cost price per unit for items that have none, typed in from the Profit report. */
export async function saveCosts(fd: FormData) {
  const s = await requireOwner();
  const entries = [...fd.entries()].filter(([k, v]) => k.startsWith("c_") && Number(String(v).replace(/,/g, "")) > 0);
  await sql.begin(async (tx) => {
    for (const [k, v] of entries) {
      const id = Number(k.slice(2)); const cost = Number(String(v).replace(/,/g, ""));
      await tx`update items set purchase_price=${cost} where id=${id}`;
      await tx`insert into item_price_history (item_id, sale_price, purchase_price, changed_by, note) select id, sale_price, purchase_price, ${s.name}, 'Cost from the profit report' from items where id=${id}`;
    }
  });
  await audit(s.name, "set_costs", "item", "many", { items: entries.length });
  revalidatePath("/", "layout");
  redirect("/reports?t=profit&saved=1");
}
