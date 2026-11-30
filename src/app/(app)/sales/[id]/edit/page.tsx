import { requireSession } from "@/lib/auth";
import { loadEdit } from "@/lib/editdata";
import { todayIST } from "@/lib/format";
import BillForm from "@/components/BillForm";
import { PageHeader } from "@/components/ui";

export default async function EditSale({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  const { initial, d } = await loadEdit(Number(id), ["sale"], "sale");
  return (
    <>
      <PageHeader title={`Edit estimate ${initial.number}`} />
      <BillForm kind="sale" items={d.items} parties={d.parties} rates={d.rates} shop={d.shop} nextNumber={d.nextNumber} today={todayIST()} initial={initial} />
    </>
  );
}
