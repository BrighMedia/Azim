import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { saveCount } from "@/app/actions/items";
import { num } from "@/lib/format";
import { Btn, Card, inputCls, Notice, PageHeader } from "@/components/ui";

export default async function CountStock({ searchParams }: { searchParams: Promise<{ done?: string; none?: string }> }) {
  await requireSession();
  const sp = await searchParams;
  const items = await sql<{ id: number; name: string; unit: string; stock: number }[]>`
    select i.id, i.name, i.unit, s.stock from items i join v_item_stock s on s.item_id=i.id
    where i.active and i.item_type='product' order by (s.stock < 0) desc, i.name`;
  return (
    <div>
      <PageHeader title="Count stock" sub="Walk the godown, type what you actually see, and leave the rest empty. Only differences are saved." />
      {sp.done ? <div className="mb-4"><Notice tone="ok">Count saved. {sp.done} items were corrected.</Notice></div> : null}
      {sp.none ? <div className="mb-4"><Notice>Type at least one counted quantity.</Notice></div> : null}
      <form action={saveCount} className="flex flex-col gap-4">
        <Card pad={false}>
          <div className="overflow-x-auto">
            <div className="min-w-[560px]">
              <div className="flex gap-3 border-b border-line px-5 py-2 text-[12px] font-semibold text-muted"><span className="flex-1">Item</span><span className="w-32 text-right">In books</span><span className="w-40 text-right">Counted</span></div>
              {items.map((i) => (
                <label key={i.id} className="flex items-center gap-3 border-b border-[#F1F4F9] px-5 py-2">
                  <span className="flex-1 font-medium">{i.name}</span>
                  <span className={`tnum w-32 text-right ${i.stock < 0 ? "font-semibold text-danger" : "text-muted"}`}>{num(i.stock)} {i.unit}</span>
                  <input name={`c_${i.id}`} inputMode="decimal" aria-label={`Counted ${i.name}`} className={`${inputCls} h-10 w-40! text-right`} />
                </label>
              ))}
            </div>
          </div>
        </Card>
        <div><Btn type="submit" className="min-h-[52px] px-8 text-[16px]">Save count</Btn></div>
      </form>
    </div>
  );
}
