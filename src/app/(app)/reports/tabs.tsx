import Link from "next/link";
import { cashStats, estimateGross, owedStats, profitStats, salesStats, stockStats } from "@/lib/stats";
import type { Period } from "@/lib/period";
import { dmy, inr, num } from "@/lib/format";
import { saveCosts } from "@/app/actions/items";
import { Btn, Card, CardTitle, Chip, Empty, Notice, Table, td, th } from "@/components/ui";
import { BarList, Bars, Delta, Stat, monthLabel } from "@/components/charts";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const pct = (n: number) => `${Math.round(n)}%`;

/* ================= SALES ================= */
export async function SalesTab({ p }: { p: Period }) {
  const d = await salesStats(p);
  const avg = d.cur.n ? d.cur.total / d.cur.n : 0;
  const avgPrev = d.prev.n ? d.prev.total / d.prev.n : 0;
  const dow = DOW.map((label, i) => ({ label, a: d.dow.find((x) => x.dow === i + 1)?.v ?? 0 }));
  const best = [...dow].sort((a, b) => b.a - a.a)[0];
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Sales" value={inr(d.cur.total)} sub={`${d.cur.n} estimates`}><Delta cur={d.cur.total} prev={d.prev.total} /></Stat>
        <Stat label="Average estimate" value={inr(avg)}><Delta cur={avg} prev={avgPrev} /></Stat>
        <Stat label="Customers who bought" value={String(d.newRep.new_c + d.newRep.repeat_c)} sub={`${d.newRep.new_c} new, ${d.newRep.repeat_c} returning`} />
        <Stat label="Best day of the week" value={best && best.a > 0 ? best.label : "-"} sub={best && best.a > 0 ? `${inr(best.a)} on average` : ""} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card><CardTitle>Sales by month</CardTitle><Bars data={d.monthly.map((m) => ({ label: monthLabel(m.m), a: m.v }))} /></Card>
        <Card><CardTitle>Average by day of week</CardTitle><Bars data={dow} height={150} /></Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle>Top customers</CardTitle>
          {d.customers.length ? <BarList rows={d.customers.map((c) => ({ label: c.name, value: c.total, sub: `${c.n} estimates`, href: c.id ? `/parties/${c.id}` : undefined }))} /> : <Empty>No sales in this period.</Empty>}
        </Card>
        <Card>
          <CardTitle>Top items</CardTitle>
          {d.items.length ? <BarList rows={d.items.map((i) => ({ label: i.name, value: i.amount, sub: `${num(i.qty)} ${i.unit} sold` }))} /> : <Empty>No sales in this period.</Empty>}
        </Card>
      </div>
      <Card>
        <CardTitle>Stopped buying? Last bought 30 to 90 days ago</CardTitle>
        {d.lapsed.length ? (
          <div className="flex flex-col">
            {d.lapsed.map((c) => (
              <Link key={c.id} href={`/parties/${c.id}`} className="flex min-h-12 items-center justify-between gap-3 border-t border-[#F1F4F9] py-2 text-ink no-underline">
                <span className="min-w-0 truncate font-medium">{c.name}</span>
                <span className="shrink-0 text-right text-[13px] text-muted">last {dmy(c.last)} · {inr(c.year_total)} this year</span>
              </Link>
            ))}
          </div>
        ) : <Empty>Nobody has gone quiet.</Empty>}
      </Card>
    </div>
  );
}

/* ================= PROFIT ================= */
export async function ProfitTab({ p }: { p: Period }) {
  const d = await profitStats(p);
  const { gross, coverage } = estimateGross(d.lines.sales, d.lines.covered, d.lines.cogs);
  const income = d.lines.sales + d.extra - d.ret;
  const profit = gross === null ? null : gross + d.extra - d.ret - d.expenses;
  const costDates = d.byItem.map((i) => i.cost_date).filter(Boolean) as string[];
  const oldest = costDates.sort()[0];
  const trend = d.monthly.map((m) => {
    const cov = m.sales > 0 ? m.covered / m.sales : 0;
    const g = m.covered > 0 && cov >= 0.5 ? (m.covered - m.cogs) * (m.sales / m.covered) : null;
    const exp = d.monthlyExp.find((e) => e.m === m.m)?.v ?? 0;
    return { label: monthLabel(m.m), a: m.sales, b: g === null ? 0 : g - exp };
  });
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Estimated profit" value={profit === null ? "Not enough data" : inr(profit)} tone={profit === null ? undefined : profit >= 0 ? "good" : "bad"} sub={profit === null ? "Add cost prices below" : `${pct((profit / Math.max(1, income)) * 100)} of sales`} />
        <Stat label="Sales" value={inr(income)} sub={d.extra ? `includes ${inr(d.extra)} Coolie charged` : undefined} />
        <Stat label="Expenses" value={inr(d.expenses)} />
        <Stat label="Cost known for" value={pct(coverage * 100)} sub="of sales value" />
      </div>
      <Notice tone={profit === null ? "danger" : "warn"}>
        {profit === null
          ? "Less than half of your sales have a known cost, so a profit figure would be a guess. Enter cost prices in the box below, or add purchases, and this fills in."
          : `This is an estimate. Cost uses the latest known purchase rate for each item${oldest ? `, and some of those rates date back to ${dmy(oldest)}` : ""}. Items with no cost are assumed to earn the same margin as the rest.`}
      </Notice>

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card>
          <CardTitle>How the profit is worked out</CardTitle>
          <div className="flex flex-col gap-2 text-[14px]">
            <Row label="Sales (before returns)" value={inr(d.lines.sales)} />
            {d.extra ? <Row label="Coolie and extra charges collected" value={inr(d.extra)} /> : null}
            {d.ret ? <Row label="Returns" value={`-${inr(d.ret)}`} /> : null}
            <Row label="Cost of goods sold" value={gross === null ? "?" : `-${inr(d.lines.sales - gross)}`} />
            <Row label="Gross profit" value={gross === null ? "?" : inr(gross)} strong />
            <Row label="Expenses" value={`-${inr(d.expenses)}`} />
            <div className="mt-1 flex items-baseline justify-between border-t border-[#EEF2F7] pt-2"><span className="font-semibold">Estimated profit</span><span className={`tnum text-[24px] font-bold ${profit !== null && profit < 0 ? "text-danger" : ""}`}>{profit === null ? "?" : inr(profit)}</span></div>
          </div>
        </Card>
        <Card>
          <CardTitle>Where the expenses went</CardTitle>
          {d.expByCat.length ? <BarList color="#B07A2A" rows={d.expByCat.map((e) => ({ label: e.name, value: e.total }))} /> : <Empty>No expenses entered in this period. If money was spent, add it so the profit is right.</Empty>}
        </Card>
      </div>

      <Card><CardTitle>Last 6 months: sales and estimated profit</CardTitle><Bars data={trend} legend={["Sales", "Estimated profit"]} /></Card>

      {d.missing.length ? (
        <Card>
          <CardTitle>Set cost prices (unlocks profit for these items)</CardTitle>
          <p className="mb-3 text-[13px] text-muted">What did one unit cost you? Leave blank to skip an item.</p>
          <form action={saveCosts} className="flex flex-col gap-2.5">
            {d.missing.map((m) => (
              <label key={m.id} className="flex items-center gap-3">
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{m.name}</span><span className="text-[12px] text-muted">sold at about {inr(m.avg_rate)} per {m.unit}</span></span>
                <input name={`c_${m.id}`} inputMode="decimal" placeholder="Cost" aria-label={`Cost of ${m.name}`} className="h-11 w-28 rounded-[10px] border border-[#D8DEE8] bg-white px-3 text-right outline-none focus:border-brand" />
              </label>
            ))}
            <div className="pt-1"><Btn type="submit">Save cost prices</Btn></div>
          </form>
        </Card>
      ) : null}

      <Card className="md:hidden">
        <CardTitle>Profit by item</CardTitle>
        {d.byItem.map((i) => {
          const m = i.cost === null ? null : i.sales - i.qty * i.cost;
          return (
            <div key={i.id} className="border-t border-[#F1F4F9] py-2.5">
              <div className="flex justify-between gap-3"><span className="min-w-0 truncate font-semibold">{i.name}</span><span className="tnum shrink-0 font-semibold">{inr(i.sales)}</span></div>
              <div className="mt-0.5 flex justify-between gap-3 text-[13px] text-muted">
                <span>{num(i.qty)} {i.unit} sold</span>
                {m === null ? <Chip tone="warn">Cost unknown</Chip> : <span className={m < 0 ? "font-semibold text-danger" : ""}>profit {inr(m)}{i.sales ? ` (${pct((m / i.sales) * 100)})` : ""}</span>}
              </div>
              {m !== null && m < 0 ? <div className="mt-0.5 text-[12px] text-danger">Check the cost price or the unit for this item.</div> : null}
            </div>
          );
        })}
      </Card>
      <Card pad={false} className="hidden md:block">
        <div className="p-5 pb-2"><CardTitle>Profit by item</CardTitle></div>
        <Table min={640}>
          <thead><tr><th className={th}>Item</th><th className={`${th} text-right`}>Sold</th><th className={`${th} text-right`}>Sales</th><th className={`${th} text-right`}>Cost per unit</th><th className={`${th} text-right`}>Profit</th><th className={`${th} text-right`}>Margin</th></tr></thead>
          <tbody>{d.byItem.map((i) => {
            const m = i.cost === null ? null : i.sales - i.qty * i.cost;
            return (
              <tr key={i.id}>
                <td className={`${td} font-medium`}>{i.name}{m !== null && m < 0 ? <div className="text-[12px] font-normal text-danger">Check the cost price or the unit</div> : null}</td>
                <td className={`${td} tnum text-right`}>{num(i.qty)} {i.unit}</td>
                <td className={`${td} tnum text-right`}>{inr(i.sales)}</td>
                <td className={`${td} tnum text-right`}>{i.cost === null ? <Chip tone="warn">Unknown</Chip> : <>{inr(i.cost)}{i.cost_date ? <div className="text-[11px] text-muted">from {dmy(i.cost_date)}</div> : null}</>}</td>
                <td className={`${td} tnum text-right font-semibold ${m !== null && m < 0 ? "text-danger" : ""}`}>{m === null ? "" : inr(m)}</td>
                <td className={`${td} tnum text-right ${m !== null && m < 0 ? "text-danger" : ""}`}>{m === null || !i.sales ? "" : pct((m / i.sales) * 100)}</td>
              </tr>
            );
          })}</tbody>
        </Table>
      </Card>
    </div>
  );
}
function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <div className={`flex justify-between gap-3 ${strong ? "border-t border-[#EEF2F7] pt-2 font-semibold" : "text-[#475569]"}`}><span>{label}</span><span className="tnum">{value}</span></div>;
}

/* ================= CASH ================= */
const KIND_IN: Record<string, string> = { sale: "Sales paid at billing", payment_in: "Payments received", purchase_return: "Purchase refunds" };
const KIND_OUT: Record<string, string> = { purchase: "Purchases paid", payment_out: "Paid to suppliers", expense: "Expenses", sale_return: "Customer refunds" };

export async function CashTab({ p }: { p: Period }) {
  const d = await cashStats(p);
  const mode = (m: string) => {
    const x = d.byMode.find((r) => r.mode === m);
    const open = (d.opening.find((r) => r.mode === m)?.v ?? 0) + (m === "cash" ? d.adj.before : 0);
    const inn = x?.inn ?? 0;
    const out = x?.out ?? 0;
    const adj = m === "cash" ? d.adj.during : 0;
    return { open, inn: inn + (adj > 0 ? adj : 0), out: out + (adj < 0 ? -adj : 0), close: open + inn - out + adj };
  };
  const cash = mode("cash"), upi = mode("upi");
  const totalIn = d.inKinds.reduce((a, k) => a + k.v, 0);
  const totalOut = d.outKinds.reduce((a, k) => a + k.v, 0);
  const lastDays = d.daily.slice(-31);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Money in" value={inr(totalIn)} />
        <Stat label="Money out" value={inr(totalOut)} />
        <Stat label="Net for the period" value={inr(totalIn - totalOut)} tone={totalIn - totalOut >= 0 ? "good" : "bad"} />
        <Stat label="Cash in hand now" value={inr(cash.close)} sub="from the books" />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {[["Cash", cash], ["UPI", upi]].map(([label, m]) => {
          const x = m as ReturnType<typeof mode>;
          return (
            <Card key={label as string}>
              <CardTitle>{label as string}</CardTitle>
              <div className="flex flex-col gap-2 text-[14px]">
                <Row label="At the start" value={inr(x.open)} /><Row label="Came in" value={`+${inr(x.inn)}`} /><Row label="Went out" value={`-${inr(x.out)}`} />
                <Row label="At the end" value={inr(x.close)} strong />
              </div>
            </Card>
          );
        })}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Card><CardTitle>Where money came from</CardTitle>{d.inKinds.length ? <BarList rows={d.inKinds.map((k) => ({ label: KIND_IN[k.kind] ?? k.kind, value: k.v }))} /> : <Empty>Nothing came in.</Empty>}</Card>
        <Card><CardTitle>Where money went</CardTitle>{d.outKinds.length ? <BarList color="#B07A2A" rows={d.outKinds.map((k) => ({ label: KIND_OUT[k.kind] ?? k.kind, value: k.v }))} /> : <Empty>Nothing went out.</Empty>}</Card>
      </div>
      <Card><CardTitle>Last 6 months: money in and out</CardTitle><Bars data={d.monthly.map((m) => ({ label: monthLabel(m.m), a: m.inn, b: m.out }))} legend={["In", "Out"]} colorB="#B07A2A" /></Card>
      {lastDays.length ? <Card><CardTitle>Net money each day{d.daily.length > 31 ? " (last 31 days)" : ""}</CardTitle><Bars data={lastDays.map((x) => ({ label: x.d.slice(8), a: x.net }))} /></Card> : null}
    </div>
  );
}

/* ================= OWED ================= */
export async function OwedTab({ p }: { p: Period }) {
  const d = await owedStats(p);
  const b = (k: string) => d.ageing.find((x) => x.bucket === k);
  const older = Math.max(0, d.totals.receivable - d.totals.unpaid);
  const rate = d.collected.sales > 0 ? (d.collected.received / d.collected.sales) * 100 : 0;
  const buckets = [["0 to 30 days", b("a")], ["31 to 60 days", b("b")], ["61 to 90 days", b("c")], ["Over 90 days", b("d")]] as const;
  const maxB = Math.max(1, older, ...buckets.map(([, x]) => x?.amt ?? 0));
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="To collect" value={inr(d.totals.receivable)} tone="bad" sub="all parties" />
        <Stat label="To pay" value={inr(d.totals.payable)} sub="to suppliers" />
        <Stat label="Money in vs sales" value={pct(rate)} sub={`${inr(d.collected.received)} received on ${inr(d.collected.sales)} of sales`} />
        <Stat label="Unpaid estimates" value={inr(d.totals.unpaid)} sub="oldest settled first" />
      </div>
      <Card>
        <CardTitle>How old is the money owed to you?</CardTitle>
        <div className="flex flex-col gap-3">
          {buckets.map(([label, x]) => (
            <div key={label}>
              <div className="flex justify-between"><span className="font-medium">{label}</span><span className="tnum font-semibold">{inr(x?.amt ?? 0)} <span className="text-[12px] font-normal text-muted">{x ? `· ${x.parties} parties` : ""}</span></span></div>
              <div className="mt-1 h-2 rounded-full bg-[#EEF2F7]"><div className="h-2 rounded-full" style={{ width: `${((x?.amt ?? 0) / maxB) * 100}%`, background: label.startsWith("Over") ? "#B42318" : label.startsWith("61") ? "#D9744A" : "#D9A441" }} /></div>
            </div>
          ))}
          {older > 0 ? (
            <div>
              <div className="flex justify-between"><span className="font-medium">Older balances carried from before</span><span className="tnum font-semibold">{inr(older)}</span></div>
              <div className="mt-1 h-2 rounded-full bg-[#EEF2F7]"><div className="h-2 rounded-full bg-[#7A6F5B]" style={{ width: `${(older / maxB) * 100}%` }} /></div>
            </div>
          ) : null}
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Card>
          <CardTitle right={<Link href="/reminders" className="text-[13px] font-semibold">Send reminders</Link>}>Who owes the most</CardTitle>
          {d.top.map((r) => (
            <Link key={r.id} href={`/parties/${r.id}`} className="flex min-h-14 items-center justify-between gap-3 border-t border-[#F1F4F9] py-2 text-ink no-underline">
              <span className="min-w-0"><span className="block truncate font-semibold">{r.name}</span><span className="text-[12px] text-muted">{r.oldest ? `oldest unpaid ${dmy(r.oldest)}` : "older balance"}</span></span>
              <span className="tnum shrink-0 font-bold text-danger">{inr(r.balance)}</span>
            </Link>
          ))}
        </Card>
        <Card><CardTitle>You owe</CardTitle>{d.payables.length ? <BarList color="#B07A2A" rows={d.payables.map((x) => ({ label: x.name, value: x.balance, href: `/parties/${x.id}` }))} /> : <Empty>You owe nobody.</Empty>}</Card>
      </div>
    </div>
  );
}

/* ================= STOCK ================= */
export async function StockTab({ p }: { p: Period }) {
  const d = await stockStats(p);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Stock worth (at cost)" value={inr(d.value.value)} sub="items in stock only" />
        <Stat label="Items below zero" value={String(d.value.neg)} tone={d.value.neg ? "bad" : undefined} sub="purchase missing or count needed" />
        <Stat label="In stock, cost unknown" value={String(d.value.nocost)} sub="left out of the worth" />
        <Stat label="Items tracked" value={String(d.value.items)} />
      </div>
      {d.value.neg ? <Notice>Items below zero cannot be valued. Enter the missing purchases or count the shelf in <Link href="/items/count">Count stock</Link> to correct them.</Notice> : null}
      <Card>
        <CardTitle>Fast sellers: how long will stock last?</CardTitle>
        {d.movers.map((m) => {
          const left = m.sold30 > 0 && m.stock > 0 ? Math.round(m.stock / (m.sold30 / 30)) : null;
          return (
            <Link key={m.id} href={`/items/${m.id}`} className="flex min-h-14 items-center justify-between gap-3 border-t border-[#F1F4F9] py-2 text-ink no-underline">
              <span className="min-w-0"><span className="block truncate font-semibold">{m.name}</span><span className="text-[12px] text-muted">sold {num(m.sold30)} {m.unit} in 30 days</span></span>
              <span className="shrink-0 text-right"><span className={`tnum block font-semibold ${m.stock < 0 ? "text-danger" : ""}`}>{num(m.stock)} {m.unit}</span>
                <span className={`text-[12px] ${left !== null && left < 7 ? "font-semibold text-danger" : "text-muted"}`}>{m.stock <= 0 ? "out of stock" : left === null ? "" : `lasts ~${left} days`}</span></span>
            </Link>
          );
        })}
      </Card>
      <Card>
        <CardTitle>Slow movers: in stock but not sold for 60 days</CardTitle>
        {d.slow.length ? (
          <div className="flex flex-col">
            {d.slow.map((s) => (
              <Link key={s.id} href={`/items/${s.id}`} className="flex min-h-12 items-center justify-between gap-3 border-t border-[#F1F4F9] py-2 text-ink no-underline">
                <span className="min-w-0 truncate font-medium">{s.name}</span>
                <span className="shrink-0 text-right text-[13px] text-muted">{num(s.stock)} {s.unit} · {s.worth ? inr(s.worth) : ""} · {s.last ? `last sold ${dmy(s.last)}` : "never sold"}</span>
              </Link>
            ))}
          </div>
        ) : <Empty>Everything in stock has sold recently.</Empty>}
      </Card>
    </div>
  );
}
