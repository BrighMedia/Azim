import { requireOwner } from "@/lib/auth";
import { loadBillFormData } from "@/lib/billdata";
import { todayIST } from "@/lib/format";
import BillForm from "@/components/BillForm";
import { PageHeader } from "@/components/ui";

export default async function NewPurchase({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  await requireOwner();
  const sp = await searchParams;
  const kind = sp.order === "1" ? "purchase_order" : "purchase";
  const d = await loadBillFormData(kind);
  return (
    <>
      <PageHeader title={kind === "purchase" ? "Record purchase" : "New purchase order"} sub="Stock goes up as soon as this is saved." />
      <BillForm kind={kind} items={d.items} parties={d.parties} rates={d.rates} shop={d.shop} nextNumber={d.nextNumber} today={todayIST()} />
    </>
  );
}
