import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { setPhone } from "@/app/actions/parties";
import { dmy, inr } from "@/lib/format";
import { remindText, waLink } from "@/lib/whatsapp";
import ReminderLink from "@/components/ReminderLink";
import { Btn, Card, Empty, inputCls, PageHeader, Table, td, th } from "@/components/ui";

type Row = { id: number; name: string; phone: string | null; balance: number; last_sale: string | null; reminded: string | null };

export default async function Reminders({ searchParams }: { searchParams: Promise<{ min?: string }> }) {
  await requireSession();
  const sp = await searchParams;
  const min = Number(sp.min) || 1000;
  const [shopRow] = await sql<{ value: { name: string } }[]>`select value from app_settings where key='shop'`;
  const shop = shopRow?.value.name ?? "S.S Tradings";
  const rows = await sql<Row[]>`
    select p.id, p.name, nullif(p.phone,'') phone, b.balance,
      (select max(txn_date) from transactions where party_id=p.id and kind='sale' and status<>'cancelled') last_sale,
      (select max(sent_at)::date::text from reminders r where r.party_id=p.id) reminded
    from parties p join v_party_balance b on b.party_id=p.id
    where p.active and b.balance >= ${min} order by b.balance desc limit 200`;
  const total = rows.reduce((a, r) => a + r.balance, 0);
  const noPhone = rows.filter((r) => !r.phone).length;
  return (
    <div>
      <PageHeader title="Payment reminders" sub={`${rows.length} parties owe ${inr(total)}. ${noPhone} have no phone number yet.`} />
      <Card className="mb-4">
        <form action="/reminders" className="flex flex-wrap items-end gap-3">
          <label><span className="mb-1.5 block text-[13px] font-semibold text-[#475569]">Only parties owing at least</span><input name="min" defaultValue={min} inputMode="numeric" className={`${inputCls} w-40!`} /></label>
          <Btn type="submit" variant="outline">Apply</Btn>
        </form>
        <p className="mt-3 text-[13px] text-muted">Tap Remind and WhatsApp opens with the message ready. Nothing is sent until you press send in WhatsApp.</p>
      </Card>
      <Card pad={false}>
        {rows.length === 0 ? <div className="p-5"><Empty>Nobody owes this much.</Empty></div> : (
          <Table min={720}>
            <thead><tr><th className={th}>Party</th><th className={`${th} text-right`}>Owes</th><th className={th}>Last sale</th><th className={th}>Last reminded</th><th className={th}>WhatsApp</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td className={td}><Link href={`/parties/${r.id}`} className="font-semibold text-ink no-underline">{r.name}</Link></td>
                <td className={`${td} tnum text-right font-semibold text-danger`}>{inr(r.balance)}</td>
                <td className={`${td} whitespace-nowrap text-muted`}>{r.last_sale ? dmy(r.last_sale) : ""}</td>
                <td className={`${td} whitespace-nowrap text-muted`}>{r.reminded ? dmy(r.reminded) : "Never"}</td>
                <td className={td}>
                  {r.phone ? <ReminderLink href={waLink(r.phone, remindText(shop, r.name, r.balance))} partyId={r.id} amount={r.balance} label="Remind" /> : (
                    <form action={setPhone} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={r.id} />
                      <input name="phone" inputMode="tel" placeholder="Add phone" aria-label={`Phone for ${r.name}`} className={`${inputCls} h-10 w-36!`} />
                      <Btn type="submit" variant="ghost" className="min-h-10 px-3">Save</Btn>
                    </form>
                  )}
                </td>
              </tr>
            ))}</tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
