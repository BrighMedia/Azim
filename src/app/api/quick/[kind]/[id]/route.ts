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
    type P = { id: number; name: string; phone: string | null; address: string | null; credit_limit: number | null };
    const [[row], shop] = await Promise.all([
      sql<{ p: P | null; balance: number; n: number; ledger: unknown[]; bills: unknown[]; payments: unknown[]; oldest: string | null }[]>`
        select (select row_to_json(x) from (select id, name, nullif(phone,'') phone, address, credit_limit from parties where id=${id}) x) p,
          (select coalesce(sum(effect),0) from v_ledger where party_id=${id}) balance,
          (select count(*) from v_ledger where party_id=${id}) n,
          coalesce((select json_agg(r order by r.txn_date desc, r.txn_id desc) from (
            select txn_id, txn_date, kind::text kind, number, note, effect, round(sum(effect) over (order by txn_date, txn_id), 2) run
            from v_ledger where party_id=${id} order by txn_date desc, txn_id desc limit 40) r), '[]'::json) ledger,
          coalesce((select json_agg(b order by b.txn_date desc, b.id desc) from (
            select t.id, t.number, t.txn_date, t.total, d.due, (current_date - t.txn_date) age
            from v_invoice_due d join transactions t on t.id=d.txn_id where d.party_id=${id} and d.due > 0.5) b), '[]'::json) bills,
          coalesce((select json_agg(x order by x.txn_date desc, x.id desc) from (
            select t.id, t.kind::text kind, t.number, t.txn_date, (t.paid + t.discount) amount, t.note,
              (select string_agg(mode, '+') from txn_payments where txn_id=t.id) mode
            from transactions t where t.party_id=${id} and t.kind in ('payment_in','payment_out') and t.status<>'cancelled'
            order by t.txn_date desc, t.id desc limit 30) x), '[]'::json) payments,
          (select min(t.txn_date) from v_invoice_due d join transactions t on t.id=d.txn_id where d.party_id=${id} and d.due > 0.5) oldest`,
      getShop(),
    ]);
    if (!row.p) return no(404, "Not found.");
    return ok({ ...row.p, balance: Math.round(row.balance * 100) / 100, entries: row.n, ledger: row.ledger, bills: row.bills, payments: row.payments, oldest: row.oldest, shop: shop.name, shopInfo: shop, owner });
  }

  if (kind === "item") {
    const [row] = await sql<{ i: { id: number; name: string; unit: string; sale_price: number; purchase_price: number; min_stock: number; stock: number } | null; moves: unknown[]; rates: unknown[]; history: unknown[] }[]>`
      select (select row_to_json(x) from (select i.id, i.name, i.unit, i.sale_price, i.purchase_price, i.min_stock, s.stock from items i join v_item_stock s on s.item_id=i.id where i.id=${id}) x) i,
        coalesce((select json_agg(m) from (select m.mdate, m.qty, m.source, m.ref, p.name party from v_stock_movements m left join transactions t on t.id=m.txn_id left join parties p on p.id=t.party_id
          where m.item_id=${id} order by m.mdate desc, m.txn_id desc nulls last, m.adj_id desc nulls last limit 25) m), '[]'::json) moves,
        coalesce((select json_agg(r) from (select p.name, r.sale_rate from party_item_rates r join parties p on p.id=r.party_id
          where r.item_id=${id} and r.sale_rate > 0 order by r.updated_at desc nulls last limit 12) r), '[]'::json) rates,
        coalesce((select json_agg(h) from (select sale_price, purchase_price, to_char(changed_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') changed_on, changed_by, note
          from item_price_history where item_id=${id} order by changed_at desc, id desc limit 15) h), '[]'::json) history`;
    if (!row.i) return no(404, "Not found.");
    return ok({ ...row.i, purchase_price: owner ? row.i.purchase_price : null, moves: row.moves, rates: row.rates, history: owner ? row.history : (row.history as { purchase_price: number }[]).map((h) => ({ ...h, purchase_price: null })), owner });
  }

  return no(404, "Not found.");
}
