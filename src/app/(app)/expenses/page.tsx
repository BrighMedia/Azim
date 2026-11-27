import { requireOwner } from "@/lib/auth";
import { sql } from "@/lib/db";
import { dmy, inr, monthStart, todayIST } from "@/lib/format";
import { Btn, Card, Empty, Field, inputCls, LinkBtn, Notice, PageHeader, Table, td, th } from "@/components/ui";

export default async function Expenses({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; saved?: string }> }) {
  await requireOwner();
  const sp = await searchParams;
  const today = todayIST();
  const from = sp.from || monthStart(today);
  const to = sp.to || today;
  const rows = await sql<{ id: number; txn_date: string; category: string | null; total: number; note: string | null; mode: string | null }[]>`
    select t.id, t.txn_date, c.name category, t.total, t.note, (select string_agg(mode, '+') from txn_payments where txn_id=t.id) mode
    from transactions t left join expense_categories c on c.id=t.category_id
    where t.kind='expense' and t.status<>'cancelled' and t.txn_date between ${from} and ${to}
    order by t.txn_date desc, t.id desc limit 500`;
  const byCat = await sql<{ name: string; total: number }[]>`
    select coalesce(c.name,'Uncategorised') name, sum(t.total) total from transactions t left join expense_categories c on c.id=t.category_id
    where t.kind='expense' and t.status<>'cancelled' and t.txn_date between ${from} and ${to} group by 1 order by 2 desc limit 8`;
  const total = rows.reduce((a, r) => a + r.total, 0);
  return (
    <div>
      <PageHeader title="Expenses" sub={`${rows.length} entries from ${dmy(from)} to ${dmy(to)}`} actions={<LinkBtn href="/expenses/new">Add expense</LinkBtn>} />
      {sp.saved ? <div className="mb-4"><Notice tone="ok">Expense saved.</Notice></div> : null}
      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-[2_1_520px]">
          <Card className="mb-4">
            <form className="flex flex-wrap items-end gap-3" action="/expenses">
              <Field label="From" className="w-[160px]"><input type="date" name="from" defaultValue={from} className={inputCls} /></Field>
              <Field label="To" className="w-[160px]"><input type="date" name="to" defaultValue={to} className={inputCls} /></Field>
              <Btn type="submit" variant="outline">Apply</Btn>
            </form>
          </Card>
          <Card pad={false}>
            {rows.length === 0 ? <div className="p-5"><Empty>No expenses in this period.</Empty></div> : (
              <Table min={520}>
                <thead><tr><th className={th}>Date</th><th className={th}>Category</th><th className={th}>Mode</th><th className={`${th} text-right`}>Amount</th></tr></thead>
                <tbody>{rows.map((r) => (
                  <tr key={r.id}><td className={`${td} whitespace-nowrap`}>{dmy(r.txn_date)}</td><td className={td}><span className="font-semibold">{r.category ?? "Uncategorised"}</span>{r.note ? <div className="text-[13px] text-muted">{r.note}</div> : null}</td><td className={`${td} uppercase`}>{r.mode}</td><td className={`${td} tnum text-right font-semibold`}>{inr(r.total)}</td></tr>
                ))}</tbody>
              </Table>
            )}
          </Card>
        </div>
        <Card className="min-w-0 flex-[1_1_300px]">
          <div className="text-[13px] text-muted">Total in this period</div>
          <div className="tnum mb-4 text-[28px] font-bold tracking-tight">{inr(total)}</div>
          {byCat.map((c) => (
            <div key={c.name} className="mb-3">
              <div className="flex justify-between"><span className="font-medium">{c.name}</span><span className="tnum font-semibold">{inr(c.total)}</span></div>
              <div className="mt-1 h-1.5 rounded-full bg-[#EEEBE3]"><div className="h-1.5 rounded-full bg-brand" style={{ width: `${(c.total / byCat[0].total) * 100}%` }} /></div>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}
