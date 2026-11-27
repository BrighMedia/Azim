import { requireOwner } from "@/lib/auth";
import BillDetail from "@/components/BillDetail";

export default async function PurchaseDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ print?: string }> }) {
  const s = await requireOwner();
  const { id } = await params;
  const sp = await searchParams;
  return <BillDetail id={Number(id)} kinds={["purchase", "purchase_order"]} base="/purchases" session={s} print={sp.print === "1"} />;
}
