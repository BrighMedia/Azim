import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { todayIST } from "@/lib/format";
import PaymentForm from "@/components/PaymentForm";
import { Notice, PageHeader } from "@/components/ui";
import { redirect } from "next/navigation";

export default async function NewPayment({ searchParams }: { searchParams: Promise<{ dir?: string; party?: string; error?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const dir = sp.dir === "out" ? "out" : "in";
  if (dir === "out" && s.role !== "owner") redirect("/?denied=1");
  const parties = await sql<{ id: number; name: string; balance: number }[]>`
    select p.id, p.name, b.balance from parties p join v_party_balance b on b.party_id=p.id where p.active order by p.name`;
  return (
    <>
      <PageHeader title={dir === "in" ? "Payment received" : "Payment made"} sub={dir === "in" ? "Money a customer has paid you." : "Money you have paid a supplier."} />
      {sp.error ? <div className="mb-4 max-w-[640px]"><Notice tone="danger">Choose a party and enter an amount.</Notice></div> : null}
      <PaymentForm dir={dir} parties={parties} today={todayIST()} preParty={sp.party ? Number(sp.party) : undefined} />
    </>
  );
}
