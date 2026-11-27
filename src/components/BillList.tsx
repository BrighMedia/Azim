import Link from "next/link";
import { sql } from "@/lib/db";
import { dmy, inr, monthStart, todayIST } from "@/lib/format";
import { Card, Chip, Empty, Field, inputCls, LinkBtn, PageHeader, Table, td, th, Btn } from "./ui";

type SP = { from?: string; to?: string; q?: string; status?: string; tab?: string };
type Row = { id: number; number: string | null; txn_date: string; party: string | null; total: number; paid: number; balance: number; status: string; kind: string; lines: string | null };

export default async function BillList({ title, kinds, base, newHref, sp, tabs }: { title: string; kinds: string[]; base: string; newHref: string; sp: SP; tabs?: { id: string; label: string; kinds: string[] }[] }) {
  const today = todayIST();
  const from = sp.from || monthStart(today);
  const to = sp.to || today;
  const q = (sp.q ?? "").trim();
  const tab = tabs?.find((t) => t.id === sp.tab) ?? tabs?.[0];
  const useKinds = tab ? tab.kinds : kinds;
  const status = sp.status ?? "";

  const rows = await sql<Row[]>`
    select t.id, t.number, t.txn_date, p.name party, t.total, t.paid, t.balance, t.status, t.kind::text kind,
      (select string_agg(i.name, ', ' order by l.position) from txn_lines l join items i on i.id=l.item_id where l.txn_id=t.id) lines
    from transactions t left join parties p on p.id=t.party_id
    where t.kind::text in ${sql(useKinds)} and t.txn_date between ${from} and ${to}
      ${q ? sql`and (p.name ilike ${"%" + q + "%"} or t.number ilike ${"%" + q + "%"})` : sql``}
      ${status === "due" ? sql`and t.balance > 0.5 and t.status<>'cancelled'` : status === "cancelled" ? sql`and t.status='cancelled'` : sql`and t.status<>'cancelled'`}
    order by t.txn_date desc, t.id desc limit 500`;
  const sum = rows.reduce((s, r) => ({ total: s.total + r.total, due: s.due + r.balance }), { total: 0, due: 0 });

  return (
    <div>
      <PageHeader title={title} sub={`${rows.length}${rows.length === 500 ? "+" : ""} entries from ${dmy(from)} to ${dmy(to)}`} actions={<LinkBtn href={newHref}>New</LinkBtn>} />
      {tabs ? (
        <div className="mb-4 inline-flex gap-0.5 rounded-xl bg-[#EAE6DC] p-1">
          {tabs.map((t) => (
            <Link key={t.id} href={`${base}?tab=${t.id}`} className={`inline-flex min-h-10 items-center rounded-[9px] px-4 no-underline ${t.id === (tab?.id) ? "bg-white font-semibold text-ink" : "font-medium text-[#4F4B43]"}`}>{t.label}</Link>
          ))}
        </div>
      ) : null}
      <Card className="mb-4">
        <form className="flex flex-wrap items-end gap-3" action={base}>
          {tab ? <input type="hidden" name="tab" value={tab.id} /> : null}
          <Field label="From" className="w-[160px]"><input type="date" name="from" defaultValue={from} className={inputCls} /></Field>
          <Field label="To" className="w-[160px]"><input type="date" name="to" defaultValue={to} className={inputCls} /></Field>
          <Field label="Party or number" className="min-w-[200px] flex-1"><input name="q" defaultValue={q} placeholder="Search" className={inputCls} /></Field>
          <Field label="Show" className="w-[150px]">
            <select name="status" defaultValue={status} className={inputCls}><option value="">All active</option><option value="due">With balance due</option><option value="cancelled">Cancelled</option></select>
          </Field>
          <Btn type="submit" variant="outline">Apply</Btn>
        </form>
        <div className="mt-4 flex flex-wrap gap-6 border-t border-[#EEEBE3] pt-3.5">
          <div><div className="text-[12px] text-muted">Total value</div><div className="tnum text-[20px] font-bold">{inr(sum.total)}</div></div>
          <div><div className="text-[12px] text-muted">Left on account</div><div className="tnum text-[20px] font-bold text-danger">{inr(sum.due)}</div></div>
        </div>
      </Card>
      <Card pad={false}>
        {rows.length === 0 ? <div className="p-5"><Empty>Nothing found for these filters.</Empty></div> : (
          <Table min={640}>
            <thead><tr><th className={th}>No.</th><th className={th}>Date</th><th className={th}>Party and items</th><th className={`${th} text-right`}>Amount</th><th className={`${th} text-center`}>Status</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-[#FAF8F4]">
                  <td className={`${td} tnum text-muted`}><Link href={`${base}/${r.id}`} className="no-underline">{r.number ?? r.id}</Link></td>
                  <td className={`${td} whitespace-nowrap`}>{dmy(r.txn_date)}</td>
                  <td className={`${td} max-w-[360px]`}>
                    <Link href={`${base}/${r.id}`} className="font-semibold text-ink no-underline">{r.party ?? "Cash sale"}</Link>
                    <div className="truncate text-[13px] text-muted">{r.lines}</div>
                  </td>
                  <td className={`${td} tnum text-right font-semibold`}>{inr(r.total)}</td>
                  <td className={`${td} text-center`}>
                    {r.status === "cancelled" ? <Chip tone="due">Cancelled</Chip> : r.kind === "purchase_order" ? <Chip tone={r.status === "open" ? "warn" : "neutral"}>{r.status === "open" ? "Open" : "Closed"}</Chip> : r.balance <= 0.5 ? <Chip tone="ok">Paid</Chip> : r.paid > 0 ? <Chip tone="warn">Part {inr(r.balance)}</Chip> : <Chip tone="due">Due</Chip>}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
