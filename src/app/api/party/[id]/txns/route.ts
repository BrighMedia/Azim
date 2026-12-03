import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export type PartyTxn = {
  id: number; kind: string; number: string | null; txn_date: string; time: string | null; amount: number; paid: number; balance: number;
  due: number | null; effect: number; run: number; note: string | null; mode: string | null; legacy: boolean;
};

/** Every transaction of one party, newest first, 40 at a time, with the running balance after each. One database trip. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const id = Number((await ctx.params).id);
  const u = new URL(req.url);
  const q = (u.searchParams.get("q") ?? "").trim().slice(0, 40);
  const type = u.searchParams.get("type") ?? "all";
  const offset = Math.max(0, Number(u.searchParams.get("offset")) || 0);
  const amount = /^\d+(\.\d+)?$/.test(q.replace(/,/g, "")) ? Number(q.replace(/,/g, "")) : null;
  const kinds = type === "sales" ? ["sale", "sale_return"] : type === "payments" ? ["payment_in", "payment_out"] : type === "purchases" ? ["purchase", "purchase_return"] : null;

  const [row] = await sql<{ rows: PartyTxn[]; n: number }[]>`
    with led as (
      select l.txn_id, l.effect, round(sum(l.effect) over (order by l.txn_date, l.txn_id), 2) run from v_ledger l where l.party_id=${id}
    ), x as (
      select t.id, t.kind::text kind, t.number, t.txn_date,
        case when t.legacy_id is not null then to_char(t.created_at at time zone 'UTC', 'HH12:MI AM') else to_char(t.created_at at time zone 'Asia/Kolkata', 'HH12:MI AM') end "time",
        case when t.kind in ('payment_in','payment_out') then t.paid + t.discount else t.total end amount, t.paid, t.balance,
        (select v.due from v_invoice_due v where v.party_id=t.party_id and v.txn_id=t.id) due,
        led.effect, led.run, t.note, (select string_agg(mode, '+') from txn_payments where txn_id=t.id) mode, t.legacy_id is not null legacy
      from led join transactions t on t.id=led.txn_id
      where true ${kinds ? sql`and t.kind::text in ${sql(kinds)}` : sql``}
        ${q ? sql`and (t.number ilike ${"%" + q + "%"} or coalesce(t.note,'') ilike ${"%" + q + "%"} ${amount !== null ? sql`or t.total = ${amount} or t.paid = ${amount}` : sql``})` : sql``}
    )
    select coalesce((select json_agg(y) from (select * from x order by txn_date desc, id desc limit 40 offset ${offset}) y), '[]'::json) rows,
      (select count(*)::int from x) n`;
  return NextResponse.json(row, { headers: { "Cache-Control": "private, no-store" } });
}
