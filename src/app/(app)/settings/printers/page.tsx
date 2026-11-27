import { requireSession } from "@/lib/auth";
import { loadShop } from "@/lib/billdata";
import PrinterSetup from "@/components/PrinterSetup";
import { PageHeader } from "@/components/ui";

export default async function PrintersPage() {
  await requireSession();
  return (
    <div className="max-w-[860px]">
      <PageHeader title="Printers" sub="Choose how bills reach the counter printer." />
      <PrinterSetup shop={await loadShop()} />
    </div>
  );
}
