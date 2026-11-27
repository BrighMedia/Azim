import { requireSession } from "@/lib/auth";
import BillList from "@/components/BillList";

export default async function SalesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireSession();
  return <BillList title="Sales" kinds={["sale"]} base="/sales" newHref="/sales/new" sp={await searchParams} />;
}
