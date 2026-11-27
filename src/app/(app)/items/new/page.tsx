import { requireSession } from "@/lib/auth";
import ItemForm from "@/components/ItemForm";
import { PageHeader } from "@/components/ui";

export default async function NewItem() {
  await requireSession();
  return (<><PageHeader title="Add item" /><ItemForm /></>);
}
