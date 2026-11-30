import { requireSession } from "@/lib/auth";
import { loadBillFormData } from "@/lib/billdata";
import { todayIST } from "@/lib/format";
import BillForm from "@/components/BillForm";
import { PageHeader } from "@/components/ui";

export default async function NewSale({ searchParams }: { searchParams: Promise<{ party?: string }> }) {
  await requireSession();
  const sp = await searchParams;
  const d = await loadBillFormData("sale");
  return (
    <>
      <PageHeader title="New sale" sub={`Estimate ${d.nextNumber}`} />
      <BillForm kind="sale" items={d.items} parties={d.parties} rates={d.rates} shop={d.shop} nextNumber={d.nextNumber} today={todayIST()} preParty={sp.party ? Number(sp.party) : null} />
    </>
  );
}
