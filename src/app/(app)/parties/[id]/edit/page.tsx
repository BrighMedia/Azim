import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import PartyForm, { type PartyRow } from "@/components/PartyForm";
import { PageHeader } from "@/components/ui";

export default async function EditParty({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  const [p] = await sql<PartyRow[]>`select id, name, phone, address, shipping_address, gstin, state, group_name, credit_limit, note, active from parties where id=${Number(id)}`;
  if (!p) notFound();
  return (<><PageHeader title={`Edit ${p.name}`} /><PartyForm p={p} /></>);
}
