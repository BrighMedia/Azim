import Link from "next/link";
import { sql } from "@/lib/db";
import { saleStatus } from "@/lib/billing";
import { dmy, inr, monthStart, todayIST } from "@/lib/format";
import { Card, Chip, Empty, Field, Icon, inputCls, LinkBtn, PageHeader, Table, td, th, Btn } from "./ui";
import Pager from "./Pager";
import { QuickLink } from "./QuickView";
import LiveSearch from "./LiveSearch";
import { Suspense } from "react";

type SP = { from?: string; to?: string; q?: string; status?: string; tab?: string; p?: string };
type Row = { id: number; number: string | null; txn_date: string; party: string | null; total: number; paid: number; balance: number; due: number; status: string; kind: string; lines: string | null };
const PAGE = 50;

const bSum = (r: Row) => {
  const st = r.status === "cancelled" ? { label: "Cancelled", tone: "due" as const } : saleStatus(r.kind === "sale" ? r.due : r.balance, r.paid, r.balance);
  return { title: `${r.kind === "sale" ? "Estimate" : r.kind === "purchase" ? "Purchase" : "Bill"} ${r.number ?? r.id}`, sub: `${r.party ?? "Cash sale"} · ${dmy(r.txn_date)}`, amount: inr(r.total), amountTone: (st.tone === "due" ? "due" : st.tone === "warn" ? "warn" : "") as "due" | "warn" | "", chip: st.label };
};

function StatusChip({ r }: { r: Row }) {
  if (r.status === "cancelled") return <Chip tone="due">Cancelled</Chip>;
  if (r.kind === "purchase_order") return <Chip tone={r.status === "open" ? "warn" : "neutral"}>{r.status === "open" ? "Open" : "Closed"}</Chip>;
  const s = saleStatus(r.kind === "sale" ? r.due : r.balance, r.paid, r.balance);
  return <Chip tone={s.tone}>{s.label}</Chip>;
}

export default async function BillList({ title, kinds, base, newHref, sp, tabs }: { title: string; kinds: string[]; base: string; newHref: string; sp: SP; tabs?: { id: string; label: string; kinds: string[] }[] }) {
  const today = todayIST();
  const from = sp.from || monthStart(today);
  const to = sp.to || today;
  const q = (sp.q ?? "").trim();
  const tab = tabs?.find((t) => t.id === sp.tab) ?? tabs?.[0];
  const useKinds = tab ? tab.kinds : kinds;
  const status = sp.status ?? "";
  const page = Math.max(1, Number(sp.p) || 1);

  const where = sql`t.kind::text in ${sql(useKinds)} and t.txn_date between ${from} and ${to}
      ${q ? sql`and (p.name ilike ${"%" + q + "%"} or t.number ilike ${"%" + q + "%"} ${/^\d+(\.\d+)?$/.test(q.replace(/,/g, "")) ? sql`or t.total = ${Number(q.replace(/,/g, ""))}` : sql``})` : sql``}
      ${status === "due" ? sql`and coalesce(d.due,0) > 0.5 and t.status<>'cancelled'` : status === "cancelled" ? sql`and t.status='cancelled'` : sql`and t.status<>'cancelled'`}`;

  // Rows and totals in ONE database trip. Each row works out its own unpaid amount only for the 50 shown;
  // the page total still looks at everything that matches the filters.
  const [{ rows, sum }] = await sql<{ rows: Row[]; sum: { n: number; total: number; due: number } }[]>`
    select coalesce((select json_agg(x order by x.txn_date desc, x.id desc) from (
        select t.id, t.number, t.txn_date, p.name party, t.total, t.paid, t.balance, coalesce(d.due,0) due, t.status, t.kind::text kind,
          (select string_agg(i.name, ', ' order by l.position) from txn_lines l join items i on i.id=l.item_id where l.txn_id=t.id) lines
        from transactions t left join parties p on p.id=t.party_id
          left join lateral (select v.due from v_invoice_due v where v.party_id=t.party_id and v.txn_id=t.id) d on true
        where ${where} order by t.txn_date desc, t.id desc limit ${PAGE} offset ${(page - 1) * PAGE}) x), '[]'::json) rows,
      (select json_build_object('n', count(*), 'total', coalesce(sum(t.total),0), 'due', coalesce(sum(d.due),0))
        from transactions t left join parties p on p.id=t.party_id left join v_invoice_due d on d.txn_id=t.id where ${where}) sum`;
  const pages = Math.max(1, Math.ceil(sum.n / PAGE));
  const keep = { from, to, q, status, tab: tab?.id };

  return (
    <div>
      <PageHeader title={title} sub={`${sum.n} from ${dmy(from)} to ${dmy(to)}`} actions={<LinkBtn href={newHref}><Icon name="plus" size={16} />{newHref.startsWith("/purchases") ? "Add purchase" : "New sale"}</LinkBtn>} />
      {tabs ? (
        <div className="mb-4 inline-flex gap-0.5 rounded-xl bg-[#E9EEF5] p-1">
          {tabs.map((t) => (
            <Link key={t.id} href={`${base}?tab=${t.id}`} className={`inline-flex min-h-11 items-center rounded-[9px] px-5 no-underline ${t.id === tab?.id ? "bg-white font-semibold text-ink" : "font-medium text-[#475569]"}`}>{t.label}</Link>
          ))}
        </div>
      ) : null}
      <Card className="mb-4">
        <form className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end" action={base}>
          {tab ? <input type="hidden" name="tab" value={tab.id} /> : null}
          <Field label="From" className="sm:w-[160px]"><input type="date" name="from" defaultValue={from} className={inputCls} /></Field>
          <Field label="To" className="sm:w-[160px]"><input type="date" name="to" defaultValue={to} className={inputCls} /></Field>
          {q ? <input type="hidden" name="q" value={q} /> : null}
          <div className="col-span-2 sm:min-w-[220px] sm:flex-1"><span className="mb-1.5 block text-[13px] font-semibold text-[#475569]">Party, number or amount</span><Suspense fallback={null}><LiveSearch placeholder="Type to search" /></Suspense></div>
          <Field label="Show" className="sm:w-[170px]">
            <select name="status" defaultValue={status} className={inputCls}><option value="">All</option><option value="due">Unpaid only</option><option value="cancelled">Cancelled</option></select>
          </Field>
          <Btn type="submit" variant="outline" className="self-end">Apply</Btn>
        </form>
        <div className="mt-4 flex flex-wrap gap-3 border-t border-[#EEF2F7] pt-4">
          <div className="rounded-2xl bg-brand-soft px-4 py-3"><div className="text-[12px] text-[#475569]">Total value</div><div className="tnum text-[22px] font-extrabold">{inr(sum.total)}</div></div>
          {useKinds.includes("sale") ? <div className="rounded-2xl bg-danger-soft px-4 py-3"><div className="text-[12px] text-[#475569]">Still unpaid</div><div className="tnum text-[22px] font-extrabold text-danger">{inr(sum.due)}</div></div> : null}
        </div>
      </Card>

      {rows.length === 0 ? <Card><Empty>Nothing found for these filters.</Empty></Card> : (
        <>
          {/* Phone: cards */}
          <div className="flex flex-col gap-2.5 md:hidden">
            {rows.map((r) => (
              <QuickLink key={r.id} kind="bill" id={r.id} href={`${base}/${r.id}`} summary={bSum(r)} className="block rounded-[14px] border border-line bg-white p-4 text-ink no-underline">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><div className="truncate text-[16px] font-semibold">{r.party ?? "Cash sale"}</div><div className="text-[13px] text-muted">{r.number} · {dmy(r.txn_date)}</div></div>
                  <div className="text-right"><div className="tnum text-[17px] font-bold">{inr(r.total)}</div><StatusChip r={r} /></div>
                </div>
                {r.lines ? <div className="mt-1.5 truncate text-[13px] text-muted">{r.lines}</div> : null}
              </QuickLink>
            ))}
          </div>
          {/* Tablet and desktop: table */}
          <Card pad={false} className="hidden md:block">
            <Table min={640}>
              <thead><tr><th className={th}>No.</th><th className={th}>Date</th><th className={th}>Party and items</th><th className={`${th} text-right`}>Amount</th><th className={`${th} text-center`}>Status</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F8FAFC]">
                    <td className={`${td} tnum text-muted`}><QuickLink kind="bill" id={r.id} href={`${base}/${r.id}`} summary={bSum(r)} className="no-underline">{r.number ?? r.id}</QuickLink></td>
                    <td className={`${td} whitespace-nowrap`}>{dmy(r.txn_date)}</td>
                    <td className={`${td} max-w-[360px]`}>
                      <QuickLink kind="bill" id={r.id} href={`${base}/${r.id}`} summary={bSum(r)} className="font-semibold text-ink no-underline">{r.party ?? "Cash sale"}</QuickLink>
                      <div className="truncate text-[13px] text-muted">{r.lines}</div>
                    </td>
                    <td className={`${td} tnum text-right font-semibold`}>{inr(r.total)}</td>
                    <td className={`${td} text-center`}><StatusChip r={r} /></td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </>
      )}
      <Pager base={base} params={keep} page={page} pages={pages} />
    </div>
  );
}
