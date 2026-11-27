import { requireOwner } from "@/lib/auth";
import BillList from "@/components/BillList";

export default async function PurchasesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireOwner();
  return (
    <BillList title="Purchases" kinds={["purchase"]} base="/purchases" newHref="/purchases/new" sp={await searchParams}
      tabs={[{ id: "bills", label: "Bills", kinds: ["purchase"] }, { id: "orders", label: "Orders", kinds: ["purchase_order"] }]} />
  );
}
