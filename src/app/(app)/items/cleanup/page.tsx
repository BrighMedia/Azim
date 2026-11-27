import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { sql } from "@/lib/db";
import { archiveItem, mergeItems } from "@/app/actions/items";
import { num } from "@/lib/format";
import { Btn, Card, CardTitle, Empty, Notice, PageHeader } from "@/components/ui";

export default async function Cleanup({ searchParams }: { searchParams: Promise<{ merged?: string; archived?: string; error?: string }> }) {
  await requireOwner();
  const sp = await searchParams;
  const pairs = await sql<{ a: number; an: string; astock: number; b: number; bn: string; bstock: number; sim: number }[]>`
    select a.id a, a.name an, sa.stock astock, b.id b, b.name bn, sb.stock bstock, similarity(a.name, b.name) sim
    from items a join items b on a.id < b.id and a.item_type='product' and b.item_type='product'
    join v_item_stock sa on sa.item_id=a.id join v_item_stock sb on sb.item_id=b.id
    where a.active and b.active and similarity(a.name, b.name) > 0.5 order by sim desc limit 30`;
  const unused = await sql<{ id: number; name: string; stock: number }[]>`
    select i.id, i.name, s.stock from items i join v_item_stock s on s.item_id=i.id
    where i.active and not exists (select 1 from txn_lines l where l.item_id=i.id) and s.stock = 0 order by i.name`;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Clean up items" sub="Vyapar left duplicates and test entries behind. Fixing them makes stock figures trustworthy." />
      {sp.merged ? <Notice tone="ok">Items merged. All bills and stock history moved to the item you kept.</Notice> : null}
      {sp.archived ? <Notice tone="ok">Item hidden from lists.</Notice> : null}
      <Card>
        <CardTitle>Possible duplicates</CardTitle>
        {pairs.length === 0 ? <Empty>No similar names found.</Empty> : pairs.map((p) => (
          <div key={`${p.a}-${p.b}`} className="flex flex-wrap items-center gap-3 border-t border-[#F2EFE8] py-3">
            <div className="min-w-[260px] flex-1">
              <div><Link href={`/items/${p.a}`} className="font-semibold no-underline">{p.an}</Link> <span className="text-muted">({num(p.astock)})</span></div>
              <div><Link href={`/items/${p.b}`} className="font-semibold no-underline">{p.bn}</Link> <span className="text-muted">({num(p.bstock)})</span></div>
            </div>
            <form action={mergeItems} className="flex gap-2">
              <input type="hidden" name="from" value={p.b} /><input type="hidden" name="to" value={p.a} />
              <Btn type="submit" variant="outline" className="min-h-10">Keep first, merge second</Btn>
            </form>
            <form action={mergeItems} className="flex gap-2">
              <input type="hidden" name="from" value={p.a} /><input type="hidden" name="to" value={p.b} />
              <Btn type="submit" variant="ghost" className="min-h-10">Keep second, merge first</Btn>
            </form>
          </div>
        ))}
      </Card>
      <Card>
        <CardTitle>Never used in a bill</CardTitle>
        {unused.length === 0 ? <Empty>Nothing unused.</Empty> : unused.map((u) => (
          <div key={u.id} className="flex items-center justify-between gap-3 border-t border-[#F2EFE8] py-2.5">
            <Link href={`/items/${u.id}`} className="font-medium no-underline">{u.name}</Link>
            <form action={archiveItem}><input type="hidden" name="id" value={u.id} /><Btn type="submit" variant="ghost" className="min-h-9">Hide</Btn></form>
          </div>
        ))}
      </Card>
    </div>
  );
}
