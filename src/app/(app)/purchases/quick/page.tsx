import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { sql } from "@/lib/db";
import { loadBillFormData } from "@/lib/billdata";
import { todayIST } from "@/lib/format";
import QuickPurchase from "@/components/QuickPurchase";
import { Notice, PageHeader } from "@/components/ui";

export default async function QuickPurchasePage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requireOwner();
  const sp = await searchParams;
  const [d, costRows, recent] = await Promise.all([
    loadBillFormData("purchase"),
    sql<{ item_id: number; cost: number }[]>`select item_id, cost from v_item_cost where cost is not null`,
    sql<{ id: number; name: string }[]>`
      select p.id, p.name from parties p join transactions t on t.party_id=p.id
      where t.kind='purchase' and t.status<>'cancelled' and p.active group by p.id, p.name order by max(t.txn_date) desc, max(t.id) desc limit 6`,
  ]);
  const costs: Record<number, number> = {};
  for (const c of costRows) costs[c.item_id] = c.cost;
  return (
    <>
      <PageHeader title="Add purchase" sub="Takes about 30 seconds. Stock and cost update by themselves." actions={<Link href="/purchases/new" className="font-semibold">Use the full form</Link>} />
      {sp.saved ? (
        <div className="mb-4 max-w-[720px]"><Notice tone="ok">Saved. Stock has gone up. <Link href={`/purchases/${sp.saved}`} className="font-semibold">View this purchase</Link>, or add another below.</Notice></div>
      ) : null}
      <QuickPurchase key={sp.saved ?? "new"} items={d.items} parties={d.parties} rates={d.rates} costs={costs} recent={recent} today={todayIST()} />
    </>
  );
}
