import { requireOwner } from "@/lib/auth";
import { sql } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import RateList, { type RateRow } from "@/components/RateList";

export default async function Rates() {
  await requireOwner();
  const rows = await sql<RateRow[]>`
    select i.id, i.name, i.unit, i.sale_price, i.purchase_price, to_char(i.price_updated_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') price_updated_at, s.stock,
      (select count(*)::int from txn_lines l join transactions t on t.id=l.txn_id where l.item_id=i.id and t.kind='sale' and t.status<>'cancelled' and t.txn_date >= current_date - 60) sold60
    from items i join v_item_stock s on s.item_id=i.id
    where i.active and i.item_type='product'
    order by sold60 desc, i.name`;
  return (
    <div>
      <PageHeader title="Weekly rates" sub="Type this week's prices. New bills use them from now on; bills already made never change." />
      <RateList rows={rows} />
    </div>
  );
}
