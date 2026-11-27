import { requireSession } from "@/lib/auth";
import BillDetail from "@/components/BillDetail";

export default async function SaleDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ print?: string }> }) {
  const s = await requireSession();
  const { id } = await params;
  const sp = await searchParams;
  return <BillDetail id={Number(id)} kinds={["sale"]} base="/sales" session={s} print={sp.print === "1"} />;
}
