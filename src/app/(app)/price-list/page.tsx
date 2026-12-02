import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getShop } from "@/lib/shop";
import { todayIST } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import PriceList, { type PriceItem, type PriceParty } from "@/components/PriceList";

export default async function PriceListPage() {
  await requireSession();
  const [items, parties, shop] = await Promise.all([
    sql<PriceItem[]>`
      select i.id, i.name, i.unit, i.sale_price, s.stock,
        exists (select 1 from txn_lines l join transactions t on t.id=l.txn_id where l.item_id=i.id and t.kind='sale' and t.status<>'cancelled' and t.txn_date >= current_date - 60) selling
      from items i join v_item_stock s on s.item_id=i.id
      where i.active and i.item_type='product' and i.sale_price > 0 order by i.name`,
    sql<PriceParty[]>`
      select p.id, p.name, p.phone, (select max(t.txn_date) from transactions t where t.party_id=p.id and t.kind='sale' and t.status<>'cancelled') last_sale
      from parties p where p.active and coalesce(p.phone,'') <> '' order by last_sale desc nulls last, p.name`,
    getShop(),
  ]);
  return (
    <div>
      <PageHeader title="Price list" sub="Pick the items, then print it or send it to customers on WhatsApp" />
      <PriceList items={items} parties={parties} shop={shop} today={todayIST()} />
    </div>
  );
}
