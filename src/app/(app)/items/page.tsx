import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { inr, num } from "@/lib/format";
import { Btn, Card, Chip, Empty, inputCls, LinkBtn, PageHeader, Table, td, th } from "@/components/ui";

type Row = { id: number; name: string; unit: string; sale_price: number; purchase_price: number; min_stock: number; stock: number; item_type: string };

export default async function Items({ searchParams }: { searchParams: Promise<{ q?: string; filter?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const f = sp.filter ?? "";
  const rows = await sql<Row[]>`
    select i.id, i.name, i.unit, i.sale_price, i.purchase_price, i.min_stock, s.stock, i.item_type
    from items i join v_item_stock s on s.item_id=i.id
    where i.active ${q ? sql`and i.name ilike ${"%" + q + "%"}` : sql``}
      ${f === "negative" ? sql`and s.stock < 0 and i.item_type='product'` : f === "low" ? sql`and s.stock >= 0 and s.stock <= i.min_stock and i.min_stock > 0` : sql``}
    order by ${f === "negative" ? sql`s.stock asc` : sql`i.name`}`;
  const value = rows.filter((r) => r.stock > 0).reduce((a, r) => a + r.stock * r.purchase_price, 0);
  return (
    <div>
      <PageHeader title="Items and stock" sub={`${rows.length} items`} actions={<>
        <LinkBtn href="/items/new">Add item</LinkBtn>
        <LinkBtn href="/items/count" variant="outline">Count stock</LinkBtn>
        {s.role === "owner" ? <LinkBtn href="/items/cleanup" variant="ghost">Clean up list</LinkBtn> : null}
      </>} />
      <Card className="mb-4">
        <form action="/items" className="flex flex-wrap items-center gap-3">
          <input name="q" defaultValue={q} placeholder="Search items" aria-label="Search items" className={`${inputCls} max-w-[320px]`} />
          <select name="filter" defaultValue={f} aria-label="Filter" className={`${inputCls} w-[200px]!`}><option value="">All items</option><option value="negative">Below zero</option><option value="low">At or below minimum</option></select>
          <Btn type="submit" variant="outline">Apply</Btn>
          {s.role === "owner" ? <span className="ml-auto text-[13px] text-muted">Stock value at purchase price: <b className="text-ink">{inr(value)}</b></span> : null}
        </form>
      </Card>
      <Card pad={false}>
        {rows.length === 0 ? <div className="p-5"><Empty>No items match.</Empty></div> : (
          <Table min={640}>
            <thead><tr><th className={th}>Item</th><th className={`${th} text-right`}>Stock</th><th className={`${th} text-right`}>Sale rate</th>{s.role === "owner" ? <th className={`${th} text-right`}>Purchase rate</th> : null}</tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id} className="hover:bg-[#FAF8F4]">
                <td className={td}><Link href={`/items/${r.id}`} className="font-semibold text-ink no-underline">{r.name}</Link>{r.item_type === "service" ? <span className="ml-2"><Chip>Service</Chip></span> : null}</td>
                <td className={`${td} tnum text-right font-semibold ${r.stock < 0 ? "text-danger" : ""}`}>{r.item_type === "service" ? "" : `${num(r.stock)} ${r.unit}`}</td>
                <td className={`${td} tnum text-right`}>{inr(r.sale_price)}</td>
                {s.role === "owner" ? <td className={`${td} tnum text-right`}>{inr(r.purchase_price)}</td> : null}
              </tr>
            ))}</tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
