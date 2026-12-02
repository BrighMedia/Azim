import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { RANGES, resolvePeriod } from "@/lib/period";
import { dmy } from "@/lib/format";
import { Btn, Card, Field, inputCls, Notice, PageHeader } from "@/components/ui";
import { CashTab, OwedTab, ProfitTab, SalesTab, StockTab } from "./tabs";

const TABS = [["sales", "Sales"], ["profit", "Profit"], ["cash", "Cash"], ["owed", "Owed"], ["stock", "Stock"]] as const;

export default async function Reports({ searchParams }: { searchParams: Promise<{ t?: string; range?: string; from?: string; to?: string; saved?: string }> }) {
  await requireOwner();
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.t) ? sp.t! : "profit";
  const p = resolvePeriod(sp);
  const q = (over: Record<string, string>) => {
    const u = new URLSearchParams({ t: tab, ...(p.range === "custom" ? { from: p.from, to: p.to } : { range: p.range }), ...over });
    return `/reports?${u.toString()}`;
  };
  const noPeriod = tab === "owed" || tab === "stock";

  return (
    <div>
      <PageHeader title="Reports" sub={noPeriod && tab === "stock" ? "Stock as it stands today" : `${dmy(p.from)} to ${dmy(p.to)}`} actions={<Link href="/reports/tables" className="font-semibold">Tables and Excel</Link>} />
      {sp.saved ? <div className="mb-4"><Notice tone="ok">Cost prices saved. Profit now includes those items.</Notice></div> : null}

      <div className="-mx-4 mb-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div className="inline-flex gap-1.5">
          {TABS.map(([k, label]) => (
            <Link key={k} href={q({ t: k })} aria-current={k === tab ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-full border px-5 text-[14px] font-semibold no-underline ${k === tab ? "border-brand bg-brand text-white" : "border-[#D8DEE8] bg-white text-ink"}`}>{label}</Link>
          ))}
        </div>
      </div>

      {tab === "stock" ? null : (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {RANGES.map(([k, label]) => (
            <Link key={k} href={`/reports?t=${tab}&range=${k}`} className={`inline-flex min-h-10 items-center rounded-lg px-3.5 text-[13px] font-semibold no-underline ${p.range === k ? "bg-[#14281D] text-white" : "bg-[#E9EEF5] text-[#475569]"}`}>{label}</Link>
          ))}
          <details className="group">
            <summary className="inline-flex min-h-10 cursor-pointer list-none items-center rounded-lg bg-[#E9EEF5] px-3.5 text-[13px] font-semibold text-[#475569]">Pick dates</summary>
            <Card className="absolute z-10 mt-1.5 w-[min(92vw,360px)] shadow-lg">
              <form action="/reports" className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="t" value={tab} />
                <Field label="From" className="flex-1"><input type="date" name="from" defaultValue={p.from} className={inputCls} /></Field>
                <Field label="To" className="flex-1"><input type="date" name="to" defaultValue={p.to} className={inputCls} /></Field>
                <Btn type="submit">Show</Btn>
              </form>
            </Card>
          </details>
        </div>
      )}

      {tab === "sales" ? <SalesTab p={p} /> : tab === "profit" ? <ProfitTab p={p} /> : tab === "cash" ? <CashTab p={p} /> : tab === "owed" ? <OwedTab p={p} /> : <StockTab p={p} />}
    </div>
  );
}
