import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { dmy, inr, monthStart, todayIST } from "@/lib/format";
import { Btn, Card, Chip, Empty, Field, inputCls, LinkBtn, PageHeader, Table, td, th } from "@/components/ui";
import Pager from "@/components/Pager";

type Row = { id: number; kind: string; number: string; txn_date: string; party_id: number; party: string; paid: number; discount: number; mode: string | null; note: string | null; status: string };

export default async function Payments({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; dir?: string; saved?: string; p?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const today = todayIST();
  const from = sp.from || monthStart(today);
  const to = sp.to || today;
  const kinds = sp.dir === "out" ? ["payment_out"] : sp.dir === "in" ? ["payment_in"] : ["payment_in", "payment_out"];
  const visible = s.role === "owner" ? kinds : kinds.filter((k) => k === "payment_in");
  const page = Math.max(1, Number(sp.p) || 1);
  const PAGE = 50;
  const [rows, [sums]] = await Promise.all([sql<Row[]>`
    select t.id, t.kind::text kind, t.number, t.txn_date, t.party_id, p.name party, t.paid, t.discount, t.note, t.status,
      (select string_agg(mode, '+') from txn_payments where txn_id=t.id) mode
    from transactions t join parties p on p.id=t.party_id
    where t.kind::text in ${sql(visible)} and t.txn_date between ${from} and ${to} and t.status<>'cancelled'
    order by t.txn_date desc, t.id desc limit ${PAGE} offset ${(page - 1) * PAGE}`,
    sql<{ n: number; inn: number; out: number }[]>`
      select count(*)::int n, coalesce(sum(paid) filter (where kind='payment_in'),0) inn, coalesce(sum(paid) filter (where kind='payment_out'),0) out
      from transactions t where t.kind::text in ${sql(visible)} and t.txn_date between ${from} and ${to} and t.status<>'cancelled'`,
  ]);
  const inSum = sums.inn;
  const outSum = sums.out;
  return (
    <div>
      <PageHeader title="Payments" sub={`${sums.n} entries from ${dmy(from)} to ${dmy(to)}`} actions={<><LinkBtn href="/payments/new?dir=in">Payment received</LinkBtn>{s.role === "owner" ? <LinkBtn href="/payments/new?dir=out" variant="outline">Payment made</LinkBtn> : null}</>} />
      <Card className="mb-4">
        <form className="flex flex-wrap items-end gap-3" action="/payments">
          <Field label="From" className="w-[160px]"><input type="date" name="from" defaultValue={from} className={inputCls} /></Field>
          <Field label="To" className="w-[160px]"><input type="date" name="to" defaultValue={to} className={inputCls} /></Field>
          <Field label="Direction" className="w-[170px]"><select name="dir" defaultValue={sp.dir ?? ""} className={inputCls}><option value="">Received and made</option><option value="in">Received only</option>{s.role === "owner" ? <option value="out">Made only</option> : null}</select></Field>
          <Btn type="submit" variant="outline">Apply</Btn>
        </form>
        <div className="mt-4 flex flex-wrap gap-6 border-t border-[#EEEBE3] pt-3.5">
          <div><div className="text-[12px] text-muted">Received</div><div className="tnum text-[20px] font-bold text-brand">{inr(inSum)}</div></div>
          {s.role === "owner" ? <div><div className="text-[12px] text-muted">Paid out</div><div className="tnum text-[20px] font-bold">{inr(outSum)}</div></div> : null}
        </div>
      </Card>
      {rows.length === 0 ? <Card><Empty>No payments in this period.</Empty></Card> : (
        <>
          <div className="flex flex-col gap-2.5 md:hidden">
            {rows.map((r) => (
              <Link key={r.id} href={`/parties/${r.party_id}`} className="flex min-h-16 items-center justify-between gap-3 rounded-[14px] border border-line bg-white px-4 py-3 text-ink no-underline">
                <div className="min-w-0"><div className="truncate text-[16px] font-semibold">{r.party}</div><div className="text-[13px] uppercase text-muted">{dmy(r.txn_date)} · {r.mode}</div></div>
                <div className={`tnum shrink-0 text-[17px] font-bold ${r.kind === "payment_in" ? "text-brand" : "text-ink"}`}>{r.kind === "payment_in" ? "+" : "-"}{inr(r.paid)}</div>
              </Link>
            ))}
          </div>
          <Card pad={false} className="hidden md:block">
            <Table min={620}>
              <thead><tr><th className={th}>No.</th><th className={th}>Date</th><th className={th}>Party</th><th className={th}>Mode</th><th className={`${th} text-right`}>Amount</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className={`${td} tnum text-muted`}>{r.number ?? r.id}</td>
                    <td className={`${td} whitespace-nowrap`}>{dmy(r.txn_date)}</td>
                    <td className={td}><Link href={`/parties/${r.party_id}`} className="font-semibold text-ink no-underline">{r.party}</Link>{r.note ? <div className="text-[13px] text-muted">{r.note}</div> : null}</td>
                    <td className={`${td} uppercase`}>{r.mode}</td>
                    <td className={`${td} tnum text-right font-semibold`}>
                      <span className={r.kind === "payment_in" ? "text-brand" : "text-ink"}>{r.kind === "payment_in" ? "+" : "-"}{inr(r.paid)}</span>
                      {r.discount > 0 ? <div className="mt-0.5"><Chip tone="warn">Discount {inr(r.discount)}</Chip></div> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </>
      )}
      <Pager base="/payments" params={{ from, to, dir: sp.dir }} page={page} pages={Math.max(1, Math.ceil(sums.n / PAGE))} />
    </div>
  );
}
