import { requireOwner } from "@/lib/auth";
import { sql } from "@/lib/db";
import { saveDayClose } from "@/app/actions/dayclose";
import { dmy, inr, KIND_LABEL, todayIST } from "@/lib/format";
import { Btn, Card, CardTitle, Chip, Field, inputCls, Notice, PageHeader, Table, td, th } from "@/components/ui";

export default async function DayClose({ searchParams }: { searchParams: Promise<{ date?: string; saved?: string }> }) {
  await requireOwner();
  const sp = await searchParams;
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : todayIST();
  const flows = await sql<{ kind: string; mode: string; amount: number }[]>`
    select kind, mode, sum(amount) amount from v_money where txn_date=${date} group by kind, mode order by kind`;
  const adj = await sql<{ v: number }[]>`select coalesce(sum(amount),0) v from cash_adjustments where adj_date=${date}`;
  const [prior] = await sql<{ close_date: string; counted_cash: number }[]>`select close_date, counted_cash from day_closes where close_date < ${date} order by close_date desc limit 1`;
  const [before] = await sql<{ v: number }[]>`
    select coalesce((select sum(amount) from v_money where mode='cash' and txn_date < ${date}),0) + coalesce((select sum(amount) from cash_adjustments where adj_date < ${date}),0) v`;
  const [existing] = await sql<{ counted_cash: number; counted_upi: number; note: string | null; closed_by: string }[]>`select counted_cash, counted_upi, note, closed_by from day_closes where close_date=${date}`;
  const history = await sql<{ close_date: string; expected_cash: number; counted_cash: number; expected_upi: number; counted_upi: number; closed_by: string }[]>`
    select close_date, expected_cash, counted_cash, expected_upi, counted_upi, closed_by from day_closes order by close_date desc limit 14`;

  const cashDay = flows.filter((f) => f.mode === "cash").reduce((a, f) => a + f.amount, 0) + adj[0].v;
  const upiDay = flows.filter((f) => f.mode === "upi").reduce((a, f) => a + f.amount, 0);
  const opening = prior ? prior.counted_cash : before.v;
  const expectedCash = Math.round((opening + cashDay) * 100) / 100;
  const label: Record<string, string> = { sale: "Sales", payment_in: "Payments received", purchase_return: "Purchase returns", purchase: "Purchases", payment_out: "Payments made", sale_return: "Sale returns", expense: "Expenses" };
  const diff = (c: number, e: number) => Math.round((c - e) * 100) / 100;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Day close" sub="Count the drawer at night and compare it with what the books say." />
      {sp.saved ? <Notice tone="ok">Day closed for {dmy(date)}.</Notice> : null}
      <Card>
        <form action="/day-close" className="flex items-end gap-3"><Field label="Day" className="w-[180px]"><input type="date" name="date" defaultValue={date} max={todayIST()} className={inputCls} /></Field><Btn type="submit" variant="outline">Show</Btn></form>
      </Card>
      <div className="flex flex-wrap items-start gap-4">
        <Card className="min-w-0 flex-[1_1_380px]" pad={false}>
          <div className="p-5 pb-2"><CardTitle>Money that moved on {dmy(date)}</CardTitle></div>
          <Table min={360}>
            <thead><tr><th className={th}>What</th><th className={th}>Mode</th><th className={`${th} text-right`}>Amount</th></tr></thead>
            <tbody>
              {flows.map((f, i) => <tr key={i}><td className={td}>{label[f.kind] ?? KIND_LABEL[f.kind]}</td><td className={`${td} uppercase`}>{f.mode}</td><td className={`${td} tnum text-right font-semibold ${f.amount < 0 ? "text-danger" : "text-brand"}`}>{inr(f.amount)}</td></tr>)}
              {adj[0].v ? <tr><td className={td}>Cash adjustments</td><td className={td}>CASH</td><td className={`${td} tnum text-right font-semibold`}>{inr(adj[0].v)}</td></tr> : null}
              {flows.length === 0 && !adj[0].v ? <tr><td className={`${td} text-muted`} colSpan={3}>Nothing moved on this day.</td></tr> : null}
            </tbody>
          </Table>
        </Card>
        <Card className="min-w-0 flex-[1_1_380px]">
          <CardTitle>Count the drawer</CardTitle>
          <div className="mb-3 text-[13px] text-muted">Opening cash {inr(opening)} {prior ? `(counted on ${dmy(prior.close_date)})` : "(from the books)"}</div>
          <form action={saveDayClose} className="flex flex-col gap-3.5">
            <input type="hidden" name="date" value={date} />
            <input type="hidden" name="expected_cash" value={expectedCash} />
            <input type="hidden" name="expected_upi" value={upiDay} />
            <div className="flex items-end gap-3"><Field label={`Cash, books say ${inr(expectedCash)}`} className="flex-1"><input name="counted_cash" required inputMode="decimal" defaultValue={existing?.counted_cash ?? ""} className={`${inputCls} h-12 text-right text-[18px] font-bold`} /></Field></div>
            <div className="flex items-end gap-3"><Field label={`UPI received, books say ${inr(upiDay)}`} className="flex-1"><input name="counted_upi" required inputMode="decimal" defaultValue={existing?.counted_upi ?? upiDay} className={`${inputCls} h-12 text-right text-[18px] font-bold`} /></Field></div>
            <Field label="Note"><input name="note" defaultValue={existing?.note ?? ""} className={inputCls} placeholder="Reason for any difference" /></Field>
            <Btn type="submit" className="min-h-[52px] text-[16px]">{existing ? "Update day close" : "Close the day"}</Btn>
          </form>
        </Card>
      </div>
      <Card pad={false}>
        <div className="p-5 pb-2"><CardTitle>Recent closes</CardTitle></div>
        <Table min={560}>
          <thead><tr><th className={th}>Day</th><th className={`${th} text-right`}>Cash counted</th><th className={`${th} text-right`}>Cash difference</th><th className={`${th} text-right`}>UPI difference</th><th className={th}>By</th></tr></thead>
          <tbody>{history.map((h) => {
            const dc = diff(h.counted_cash, h.expected_cash), du = diff(h.counted_upi, h.expected_upi);
            return <tr key={h.close_date}><td className={td}>{dmy(h.close_date)}</td><td className={`${td} tnum text-right`}>{inr(h.counted_cash)}</td><td className={`${td} text-right`}>{dc === 0 ? <Chip tone="ok">Matches</Chip> : <Chip tone={dc < 0 ? "due" : "warn"}>{inr(dc)}</Chip>}</td><td className={`${td} text-right`}>{du === 0 ? <Chip tone="ok">Matches</Chip> : <Chip tone={du < 0 ? "due" : "warn"}>{inr(du)}</Chip>}</td><td className={td}>{h.closed_by}</td></tr>;
          })}{history.length === 0 ? <tr><td className={`${td} text-muted`} colSpan={5}>No days closed yet.</td></tr> : null}</tbody>
        </Table>
      </Card>
    </div>
  );
}
