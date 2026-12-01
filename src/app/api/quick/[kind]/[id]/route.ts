import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { loadBill } from "@/lib/billdata";
import { getShop } from "@/lib/shop";

export const dynamic = "force-dynamic";

const no = (status: number, error: string) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
const ok = (body: unknown) => NextResponse.json(body, { headers: { "Cache-Control": "private, no-store" } });

/** Small JSON for the pop-up views (estimate, party, item), each in a single database trip. */
export async function GET(_req: Request, ctx: { params: Promise<{ kind: string; id: string }> }) {
  const s = await getSession();
  if (!s) return no(401, "Please sign in again.");
  const { kind, id: raw } = await ctx.params;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) return no(400, "Bad id.");
  const owner = s.role === "owner";

  if (kind === "bill") {
    const bill = await loadBill(id);
    if (!bill) return no(404, "Not found.");
    if (!owner && !["sale", "sale_return"].includes(bill.t.kind)) return no(404, "Not found.");
    const { t, r } = bill;
    return ok({ kind: t.kind, status: t.status, due: t.due, phone: t.phone, partyId: t.party_id, note: t.note, createdBy: t.created_by, balance: t.balance, paid: t.paid, total: t.total, r });
  }

  if (kind === "party") {
    const [[row], shop] = await Promise.all([
      sql<{ p: { id: number; name: string; phone: string | null; address: string | null; credit_limit: number | null } | null; balance: number; n: number; ledger: { txn_id: number; txn_date: string; kind: string; number: string | null; note: string | null; effect: number }[] }[]>`
        select (select row_to_json(x) from (select id, name, nullif(phone,'') phone, address, credit_limit from parties where id=${id}) x) p,
          (select coalesce(sum(effect),0) from v_ledger where party_id=${id}) balance,
          (select count(*) from v_ledger where party_id=${id}) n,
          coalesce((select json_agg(r order by r.txn_date desc, r.txn_id desc) from (
            select txn_id, txn_date, kind::text kind, number, note, effect from v_ledger where party_id=${id} order by txn_date desc, txn_id desc limit 8) r), '[]'::json) ledger`,
      getShop(),
    ]);
    if (!row.p) return no(404, "Not found.");
    return ok({ ...row.p, balance: Math.round(row.balance * 100) / 100, entries: row.n, ledger: row.ledger, shop: shop.name, owner });
  }

  if (kind === "item") {
    const [row] = await sql<{ i: { id: number; name: string; unit: string; sale_price: number; purchase_price: number; min_stock: number; stock: number } | null; moves: { mdate: string; qty: number; source: string; ref: string | null }[] }[]>`
      select (select row_to_json(x) from (select i.id, i.name, i.unit, i.sale_price, i.purchase_price, i.min_stock, s.stock from items i join v_item_stock s on s.item_id=i.id where i.id=${id}) x) i,
        coalesce((select json_agg(m) from (select mdate, qty, source, ref from v_stock_movements where item_id=${id} order by mdate desc, txn_id desc nulls last, adj_id desc nulls last limit 8) m), '[]'::json) moves`;
    if (!row.i) return no(404, "Not found.");
    return ok({ ...row.i, purchase_price: owner ? row.i.purchase_price : null, moves: row.moves, owner });
  }

  return no(404, "Not found.");
}
