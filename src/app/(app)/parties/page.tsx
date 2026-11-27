import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { dmy, inr } from "@/lib/format";
import { Btn, Card, Chip, Empty, inputCls, LinkBtn, PageHeader, Table, td, th } from "@/components/ui";

type Row = { id: number; name: string; phone: string | null; balance: number; last: string | null };

export default async function Parties({ searchParams }: { searchParams: Promise<{ q?: string; tab?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const tab = sp.tab ?? "all";
  const rows = await sql<Row[]>`
    select p.id, p.name, nullif(p.phone,'') phone, b.balance,
      (select max(txn_date) from transactions t where t.party_id=p.id and t.status<>'cancelled' and t.kind in ('sale','purchase','payment_in','payment_out')) last
    from parties p join v_party_balance b on b.party_id=p.id
    where p.active
      ${q ? sql`and (p.name ilike ${"%" + q + "%"} or p.phone like ${"%" + q + "%"})` : sql``}
      ${tab === "collect" ? sql`and b.balance > 0.5` : tab === "pay" ? sql`and b.balance < -0.5` : tab === "nophone" ? sql`and coalesce(p.phone,'')=''` : sql``}
    order by ${tab === "collect" ? sql`b.balance desc` : tab === "pay" ? sql`b.balance asc` : sql`p.name`} limit 600`;
  const tabs = [["all", "All"], ["collect", "To collect"], ...(s.role === "owner" ? [["pay", "To pay"]] : []), ["nophone", "No phone"]];
  const collect = rows.filter((r) => r.balance > 0).reduce((a, r) => a + r.balance, 0);
  return (
    <div>
      <PageHeader title="Parties" sub={`${rows.length} shown`} actions={<LinkBtn href="/parties/new">Add party</LinkBtn>} />
      <Card className="mb-4">
        <form action="/parties" className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="tab" value={tab} />
          <input name="q" defaultValue={q} placeholder="Search by name or phone" aria-label="Search parties" className={`${inputCls} max-w-[360px]`} />
          <Btn type="submit" variant="outline">Search</Btn>
          <div className="ml-auto inline-flex gap-0.5 rounded-xl bg-[#EAE6DC] p-1">
            {tabs.map(([id, label]) => (
              <Link key={id} href={`/parties?tab=${id}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={`inline-flex min-h-10 items-center rounded-[9px] px-3.5 no-underline ${tab === id ? "bg-white font-semibold text-ink" : "font-medium text-[#4F4B43]"}`}>{label}</Link>
            ))}
          </div>
        </form>
        {tab === "collect" ? <div className="mt-3 text-[13px] text-muted">Total to collect: <b className="text-ink">{inr(collect)}</b></div> : null}
      </Card>
      <Card pad={false}>
        {rows.length === 0 ? <div className="p-5"><Empty>No parties match.</Empty></div> : (
          <Table min={560}>
            <thead><tr><th className={th}>Name</th><th className={th}>Phone</th><th className={th}>Last activity</th><th className={`${th} text-right`}>Balance</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id} className="hover:bg-[#FAF8F4]">
                <td className={td}><Link href={`/parties/${r.id}`} className="font-semibold text-ink no-underline">{r.name}</Link></td>
                <td className={`${td} tnum`}>{r.phone ?? <span className="text-muted">None</span>}</td>
                <td className={`${td} whitespace-nowrap text-muted`}>{r.last ? dmy(r.last) : ""}</td>
                <td className={`${td} tnum text-right font-semibold`}>
                  {r.balance > 0.5 ? <span className="text-danger">{inr(r.balance)}</span> : r.balance < -0.5 ? <Chip tone="warn">You owe {inr(-r.balance)}</Chip> : <span className="text-muted">0</span>}
                </td>
              </tr>
            ))}</tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
