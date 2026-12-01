import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { adjustStock } from "@/app/actions/items";
import { dmy, inr, num, todayIST } from "@/lib/format";
import { Btn, Card, CardTitle, Field, inputCls, LinkBtn, Notice, Table, td, th } from "@/components/ui";

type M = { mdate: string; qty: number; source: string; txn_id: number | null; ref: string | null };
const SRC: Record<string, string> = { sale: "Sale", purchase: "Purchase", sale_return: "Sale return", purchase_return: "Purchase return", opening: "Opening stock", add: "Stock added", reduce: "Stock reduced", count: "Stock count" };

export default async function ItemPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const s = await requireSession();
  const { id } = await params;
  const sp = await searchParams;
  type I = { id: number; name: string; unit: string; sale_price: number; purchase_price: number; stock: number; min_stock: number };
  // One database trip for the item and its history.
  const [row] = await sql<{ i: I | null; moves: M[] }[]>`
    select (select row_to_json(x) from (select i.id, i.name, i.unit, i.sale_price, i.purchase_price, i.min_stock, s.stock from items i join v_item_stock s on s.item_id=i.id where i.id=${Number(id)}) x) i,
      coalesce((select json_agg(m) from (select mdate, qty, source, txn_id, ref from v_stock_movements where item_id=${Number(id)} order by mdate desc, txn_id desc nulls last, adj_id desc nulls last limit 200) m), '[]'::json) moves`;
  const i = row.i;
  if (!i) notFound();
  const moves = row.moves;
  return (
    <div className="flex flex-col gap-5">
      {sp.saved ? <Notice tone="ok">Stock updated.</Notice> : null}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/items" className="text-[13px] font-semibold">Back to items</Link>
          <h1 className="mt-1 text-[28px] font-bold tracking-tight">{i.name}</h1>
          <div className="text-muted">Sale {inr(i.sale_price)}{s.role === "owner" ? ` · Purchase ${inr(i.purchase_price)}` : ""} per {i.unit}</div>
        </div>
        <LinkBtn href={`/items/${i.id}/edit`} variant="ghost">Edit</LinkBtn>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <Card className="min-w-[240px] flex-[1_1_240px]">
          <div className="text-[13px] font-semibold text-muted">In stock now</div>
          <div className={`tnum text-[30px] font-bold tracking-tight ${i.stock < 0 ? "text-danger" : ""}`}>{num(i.stock)} {i.unit}</div>
          {i.stock < 0 ? <p className="mt-1 text-[13px] text-danger">Below zero: a purchase is missing or a count is needed.</p> : null}
        </Card>
        <Card className="min-w-[300px] flex-[2_1_420px]">
          <CardTitle>Adjust stock</CardTitle>
          <form action={adjustStock} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="item_id" value={i.id} />
            <Field label="Change" className="w-[150px]"><select name="dir" className={inputCls}><option value="add">Add stock</option><option value="reduce">Reduce stock</option></select></Field>
            <Field label="Quantity" className="w-[130px]"><input name="qty" inputMode="decimal" required className={`${inputCls} text-right`} /></Field>
            <Field label="Date" className="w-[170px]"><input name="date" type="date" defaultValue={todayIST()} className={inputCls} /></Field>
            <Field label="Reason" className="min-w-[160px] flex-1"><input name="note" className={inputCls} placeholder="Damage, found, sample" /></Field>
            <Btn type="submit" variant="outline">Save</Btn>
          </form>
        </Card>
      </div>
      <Card pad={false}>
        <div className="p-5 pb-2"><CardTitle right={<span className="text-[13px] text-muted">Latest {moves.length}</span>}>Stock history</CardTitle></div>
        <Table min={520}>
          <thead><tr><th className={th}>Date</th><th className={th}>What happened</th><th className={`${th} text-right`}>Change</th></tr></thead>
          <tbody>{moves.map((m, k) => (
            <tr key={k}>
              <td className={`${td} whitespace-nowrap`}>{dmy(m.mdate)}</td>
              <td className={td}>{m.txn_id && (m.source === "sale" || (m.source === "purchase" && s.role === "owner")) ? <Link href={`/${m.source === "sale" ? "sales" : "purchases"}/${m.txn_id}`} className="no-underline">{SRC[m.source]} {m.ref}</Link> : <span>{SRC[m.source] ?? m.source}{m.ref && m.source !== "sale" ? ` ${m.ref}` : ""}</span>}</td>
              <td className={`${td} tnum text-right font-semibold ${m.qty < 0 ? "text-danger" : "text-brand"}`}>{m.qty > 0 ? "+" : ""}{num(m.qty)}</td>
            </tr>
          ))}</tbody>
        </Table>
      </Card>
    </div>
  );
}
