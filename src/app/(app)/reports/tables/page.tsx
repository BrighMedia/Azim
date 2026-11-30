import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { REPORT_LIST, runReport } from "@/lib/reports";
import { dmy, inr, KIND_LABEL, monthStart, num, todayIST } from "@/lib/format";
import { Btn, Card, Empty, Field, inputCls, LinkBtn, Notice, PageHeader, Table, td, th } from "@/components/ui";

export default async function ReportTables({ searchParams }: { searchParams: Promise<{ r?: string; from?: string; to?: string }> }) {
  await requireOwner();
  const sp = await searchParams;
  const today = todayIST();
  const from = sp.from || monthStart(today);
  const to = sp.to || today;
  const id = REPORT_LIST.some(([k]) => k === sp.r) ? sp.r! : "daybook";
  const rep = await runReport(id, from, to);
  const cell = (c: { key: string; type?: string }, v: string | number | null) => {
    if (v === null || v === undefined || v === "") return "";
    if (c.type === "money") return inr(Number(v));
    if (c.type === "qty") return num(Number(v));
    if (c.type === "date") return dmy(String(v));
    if (c.key === "kind") return KIND_LABEL[String(v)] ?? String(v);
    return String(v);
  };
  const csv = `/reports/export?r=${id}&from=${from}&to=${to}`;
  return (
    <div>
      <PageHeader title="Tables and Excel" sub={rep.dated ? `${dmy(from)} to ${dmy(to)}` : "As of now"} actions={<LinkBtn href={csv} variant="outline">Download for Excel</LinkBtn>} />
      <div className="mb-4 flex flex-wrap gap-1.5">
        {REPORT_LIST.map(([k, label]) => (
          <Link key={k} href={`/reports/tables?r=${k}&from=${from}&to=${to}`} className={`inline-flex min-h-10 items-center rounded-full border px-4 text-[13px] font-semibold no-underline ${k === id ? "border-brand bg-brand text-white" : "border-[#D4CEC0] bg-white text-ink"}`}>{label}</Link>
        ))}
      </div>
      {rep.dated ? (
        <Card className="mb-4">
          <form action="/reports/tables" className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="r" value={id} />
            <Field label="From" className="w-[160px]"><input type="date" name="from" defaultValue={from} className={inputCls} /></Field>
            <Field label="To" className="w-[160px]"><input type="date" name="to" defaultValue={to} className={inputCls} /></Field>
            <Btn type="submit" variant="outline">Apply</Btn>
          </form>
        </Card>
      ) : null}
      {rep.note ? <div className="mb-4"><Notice>{rep.note}</Notice></div> : null}
      <Card pad={false}>
        {rep.rows.length === 0 ? <div className="p-5"><Empty>No data for this period.</Empty></div> : (
          <Table min={560}>
            <thead><tr>{rep.cols.map((c) => <th key={c.key} className={`${th} ${["money", "qty", "int"].includes(c.type ?? "") ? "text-right" : ""}`}>{c.label}</th>)}</tr></thead>
            <tbody>{rep.rows.slice(0, 1000).map((r, i) => (
              <tr key={i}>{rep.cols.map((c) => <td key={c.key} className={`${td} ${["money", "qty", "int"].includes(c.type ?? "") ? "tnum text-right" : ""} ${c.type === "money" && Number(r[c.key]) < 0 ? "text-danger" : ""}`}>{cell(c, r[c.key])}</td>)}</tr>
            ))}</tbody>
          </Table>
        )}
      </Card>
      {rep.rows.length > 1000 ? <p className="mt-2 text-[13px] text-muted">Showing the first 1,000 rows. Download for the full list.</p> : null}
    </div>
  );
}
