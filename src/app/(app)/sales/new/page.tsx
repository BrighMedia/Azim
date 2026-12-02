import { requireSession } from "@/lib/auth";
import { loadBillFormData } from "@/lib/billdata";
import { loadCopy } from "@/lib/editdata";
import { todayIST } from "@/lib/format";
import BillForm from "@/components/BillForm";
import { PageHeader } from "@/components/ui";

export default async function NewSale({ searchParams }: { searchParams: Promise<{ party?: string; from?: string }> }) {
  await requireSession();
  const sp = await searchParams;
  const [d, copy] = await Promise.all([loadBillFormData("sale"), sp.from ? loadCopy(Number(sp.from)) : Promise.resolve(null)]);
  return (
    <>
      <PageHeader title="New sale" sub={`Estimate ${d.nextNumber} · not a tax invoice`} />
      <BillForm kind="sale" items={d.items} parties={d.parties} rates={d.rates} shop={d.shop} nextNumber={d.nextNumber} today={todayIST()}
        preParty={sp.party ? Number(sp.party) : null} copy={copy ?? undefined} />
    </>
  );
}
