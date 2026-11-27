import { requireSession } from "@/lib/auth";
import PartyForm from "@/components/PartyForm";
import { PageHeader } from "@/components/ui";

export default async function NewParty() {
  await requireSession();
  return (<><PageHeader title="Add party" /><PartyForm /></>);
}
