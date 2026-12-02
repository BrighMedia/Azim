import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { inr } from "@/lib/format";
import { Icon, LinkBtn, PageHeader } from "@/components/ui";
import StockTable, { type StockRow } from "@/components/StockTable";

export default async function Items({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const owner = s.role === "owner";
  // Every item in one trip (there are only a few dozen), so search and filters work instantly in the browser.
  const rows = await sql<StockRow[]>`
    select i.id, i.name, i.unit, nullif(i.alt_unit,'') alt_unit, i.alt_factor, i.sale_price, i.purchase_price, i.min_stock, s.stock, i.item_type, not i.active hidden,
      (select max(t.txn_date) from txn_lines l join transactions t on t.id=l.txn_id where l.item_id=i.id and t.kind='sale' and t.status<>'cancelled') last_sold
    from items i join v_item_stock s on s.item_id=i.id
    order by i.name`;
  const visible = rows.filter((r) => !r.hidden);
  const inStock = visible.filter((r) => r.item_type === "product" && r.stock > 0.0005);
  const value = inStock.reduce((a, r) => a + r.stock * r.purchase_price, 0);
  const noCost = inStock.filter((r) => !(r.purchase_price > 0)).length;
  const below = visible.filter((r) => r.item_type === "product" && r.stock < -0.0005).length;
  return (
    <div>
      <PageHeader title="Stock" sub="Search, edit prices and stock right in the list" actions={<>
        {owner ? <LinkBtn href="/items/rates" variant="outline"><Icon name="tag" size={16} />Weekly rates</LinkBtn> : null}
        <LinkBtn href="/items/count" variant="ghost">Count stock</LinkBtn>
        <LinkBtn href="/items/new"><Icon name="plus" size={16} />Add item</LinkBtn>
      </>} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card-shadow rounded-2xl border border-line bg-white px-4 py-3.5"><div className="text-[12px] text-muted">Items in stock</div><div className="tnum text-[22px] font-extrabold">{inStock.length}</div></div>
        {owner ? <div className="card-shadow rounded-2xl border border-line bg-white px-4 py-3.5"><div className="text-[12px] text-muted">Stock value at cost</div><div className="tnum text-[22px] font-extrabold">{inr(value)}</div></div> : null}
        <div className="card-shadow rounded-2xl border border-line bg-white px-4 py-3.5"><div className="text-[12px] text-muted">Below zero</div><div className={`tnum text-[22px] font-extrabold ${below ? "text-danger" : "text-ok"}`}>{below}</div></div>
        {owner ? <div className={`rounded-2xl border px-4 py-3.5 ${noCost ? "border-warn-line bg-warn-bg" : "border-line bg-white"}`}><div className="text-[12px] text-warn-ink">No cost price</div><div className="tnum text-[22px] font-extrabold text-buy">{noCost} of {inStock.length}</div></div> : null}
      </div>
      <StockTable rows={rows} owner={owner} startEditing={sp.edit === "1"} />
    </div>
  );
}
