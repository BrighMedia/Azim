import { requireOwner } from "@/lib/auth";
import { loadEdit } from "@/lib/editdata";
import { loadTxn } from "@/lib/billdata";
import { todayIST } from "@/lib/format";
import BillForm from "@/components/BillForm";
import { PageHeader } from "@/components/ui";

export default async function EditPurchase({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner();
  const { id } = await params;
  const t = await loadTxn(Number(id));
  const kind = t?.kind === "purchase_order" ? "purchase_order" : "purchase";
  const { initial, d } = await loadEdit(Number(id), ["purchase", "purchase_order"], kind);
  return (
    <>
      <PageHeader title={`Edit ${kind === "purchase" ? "purchase" : "order"} ${initial.number}`} />
      <BillForm kind={kind} items={d.items} parties={d.parties} rates={d.rates} shop={d.shop} nextNumber={d.nextNumber} today={todayIST()} initial={initial} />
    </>
  );
}
