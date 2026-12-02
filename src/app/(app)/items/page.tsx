import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { inr, num } from "@/lib/format";
import { QuickLink } from "@/components/QuickView";
import { Btn, Card, Chip, Empty, inputCls, LinkBtn, PageHeader, Table, td, th } from "@/components/ui";

type Row = { id: number; name: string; unit: string; sale_price: number; purchase_price: number; min_stock: number; stock: number; item_type: string };

const iSum = (r: Row) => ({ title: r.name, sub: `Sale ${inr(r.sale_price)} per ${r.unit}`, amount: r.item_type === "service" ? "" : `${num(r.stock)} ${r.unit}`, amountTone: (r.stock < 0 ? "due" : "") as "due" | "" });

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
      {rows.length === 0 ? <Card><Empty>No items match.</Empty></Card> : (
        <>
          <div className="flex flex-col gap-2.5 md:hidden">
            {rows.map((r) => (
              <QuickLink key={r.id} kind="item" id={r.id} href={`/items/${r.id}`} summary={iSum(r)} className="flex min-h-16 items-center justify-between gap-3 rounded-[14px] border border-line bg-white px-4 py-3 text-ink no-underline">
                <div className="min-w-0"><div className="truncate text-[16px] font-semibold">{r.name}</div><div className="text-[13px] text-muted">Sale {inr(r.sale_price)} per {r.unit}</div></div>
                <div className={`tnum shrink-0 text-right text-[16px] font-bold ${r.stock < 0 ? "text-danger" : ""}`}>{r.item_type === "service" ? "" : `${num(r.stock)} ${r.unit}`}</div>
              </QuickLink>
            ))}
          </div>
          <Card pad={false} className="hidden md:block">
            <Table min={640}>
              <thead><tr><th className={th}>Item</th><th className={`${th} text-right`}>Stock</th><th className={`${th} text-right`}>Sale rate</th>{s.role === "owner" ? <th className={`${th} text-right`}>Purchase rate</th> : null}</tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.id} className="hover:bg-[#F8FAFC]">
                  <td className={td}><QuickLink kind="item" id={r.id} href={`/items/${r.id}`} summary={iSum(r)} className="font-semibold text-ink no-underline">{r.name}</QuickLink>{r.item_type === "service" ? <span className="ml-2"><Chip>Service</Chip></span> : null}</td>
                  <td className={`${td} tnum text-right font-semibold ${r.stock < 0 ? "text-danger" : ""}`}>{r.item_type === "service" ? "" : `${num(r.stock)} ${r.unit}`}</td>
                  <td className={`${td} tnum text-right`}>{inr(r.sale_price)}</td>
                  {s.role === "owner" ? <td className={`${td} tnum text-right`}>{inr(r.purchase_price)}</td> : null}
                </tr>
              ))}</tbody>
            </Table>
          </Card>
        </>
      )}
    </div>
  );
}
