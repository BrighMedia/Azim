import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

type Out = {
  parties: { id: number; name: string; phone: string | null; balance: number }[];
  items: { id: number; name: string; unit: string; stock: number }[];
  bills: { id: number; kind: string; number: string | null; party: string | null; total: number; txn_date: string; status: string }[];
};

/** Search everywhere: parties, items and bills in one database trip. */
export async function GET(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 60);
  if (!q) return NextResponse.json({ parties: [], items: [], bills: [] });
  const like = `%${q}%`;
  const digits = q.replace(/\D/g, "");
  const amount = /^\d+(\.\d+)?$/.test(q.replace(/,/g, "")) ? Number(q.replace(/,/g, "")) : null;
  const kinds = s.role === "owner" ? ["sale", "purchase", "purchase_order", "sale_return", "purchase_return"] : ["sale", "sale_return"];
  const [row] = await sql<{ r: Out }[]>`
    select json_build_object(
      'parties', coalesce((select json_agg(x) from (
          select p.id, p.name, nullif(p.phone,'') phone, b.balance from parties p join v_party_balance b on b.party_id=p.id
          where p.active and (p.name ilike ${like} ${digits.length >= 3 ? sql`or p.phone like ${"%" + digits + "%"}` : sql``})
          order by (p.name ilike ${q + "%"}) desc, abs(b.balance) desc, p.name limit 6) x), '[]'::json),
      'items', coalesce((select json_agg(x) from (
          select i.id, i.name, i.unit, s.stock from items i join v_item_stock s on s.item_id=i.id
          where i.active and i.name ilike ${like} order by (i.name ilike ${q + "%"}) desc, i.name limit 6) x), '[]'::json),
      'bills', coalesce((select json_agg(x) from (
          select t.id, t.kind::text kind, t.number, p.name party, t.total, t.txn_date, t.status from transactions t left join parties p on p.id=t.party_id
          where t.kind::text in ${sql(kinds)} and (t.number ilike ${like} ${amount !== null ? sql`or t.total = ${amount}` : sql``} or p.name ilike ${like})
          order by (t.number = ${q}) desc, t.txn_date desc, t.id desc limit 6) x), '[]'::json)
    ) r`;
  return NextResponse.json(row.r, { headers: { "Cache-Control": "private, no-store" } });
}
