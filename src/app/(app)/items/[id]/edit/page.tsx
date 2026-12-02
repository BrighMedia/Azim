import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import ItemForm, { type ItemRow } from "@/components/ItemForm";
import { PageHeader } from "@/components/ui";

export default async function EditItem({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  const [i] = await sql<ItemRow[]>`select id, name, code, unit, alt_unit, alt_factor, sale_price, purchase_price, min_stock, item_type, active, note from items where id=${Number(id)}`;
  if (!i) notFound();
  return (<><PageHeader title={`Edit ${i.name}`} /><ItemForm i={i} /></>);
}
