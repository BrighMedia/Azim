import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { loadDashboard } from "@/lib/dashboard";
import { dmy, dmyShort, inr, num, todayIST, weekday, addDays } from "@/lib/format";
import { Card, CardTitle, Chip, Icon, LinkBtn, Notice } from "@/components/ui";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ date?: string; denied?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const today = todayIST();
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;
  const owner = s.role === "owner";
  const d = await loadDashboard(date);

  const gapDays = (from: string | null) => (from ? Math.round((Date.parse(date) - Date.parse(from)) / 86400000) : null);
  const alerts: { title: string; body: string; cta: string; href: string }[] = [];
  const pg = gapDays(d.last.purchase);
  if (owner && (pg === null || pg > 7)) {
    alerts.push({ title: d.last.purchase ? `No purchase recorded since ${dmy(d.last.purchase)}` : "No purchase has been recorded yet", body: "Stock figures cannot be trusted until purchases are entered.", cta: "Record purchase", href: "/purchases/new" });
  }
  if (d.neg > 0) {
    alerts.push({ title: `${d.neg} items show stock below zero`, body: d.negWorst[0] ? `Largest gap: ${d.negWorst[0].name}, ${num(-d.negWorst[0].stock)} ${d.negWorst[0].unit} short.` : "", cta: "Count stock", href: "/items/count" });
  }
  const eg = gapDays(d.last.expense);
  if (owner && (eg === null || eg > 14)) {
    alerts.push({ title: d.last.expense ? `No expense recorded since ${dmy(d.last.expense)}` : "No expense has been recorded yet", body: "Profit will look higher than it really is.", cta: "Add expense", href: "/expenses/new" });
  }
  if (d.ph.with_phone < d.ph.total * 0.5) {
    alerts.push({ title: `Only ${d.ph.with_phone} of ${d.ph.total} parties have a phone number`, body: "WhatsApp reminders and invoices need a number. Add them from the Reminders page.", cta: "Add numbers", href: "/reminders" });
  }

  const maxBar = Math.max(1, ...d.bars.map((b) => b.v));
  const monthMoneyTotal = d.monthMoney.cash + d.monthMoney.upi + d.monthMoney.cheque;
  const cashPct = monthMoneyTotal ? (d.monthMoney.cash / monthMoneyTotal) * 100 : 0;
  const upiPct = monthMoneyTotal ? (d.monthMoney.upi / monthMoneyTotal) * 100 : 0;
  const monthName = new Date(date + "T00:00:00Z").toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
  const prevName = new Date(addDays(date.slice(0, 7) + "-01", -1) + "T00:00:00Z").toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });

  const kpis = [
    { label: date === today ? "Sales today" : `Sales on ${dmy(date)}`, value: inr(d.today.total), sub: `${d.today.n} invoices` },
    { label: "Money in", value: inr(d.moneyToday.total), sub: `Cash sales ${inr(d.salesCash)} and payments ${inr(d.payIn)}` },
    { label: "To collect", value: inr(d.owe.collect), sub: `from ${d.owe.collect_n} parties` },
    ...(owner ? [{ label: "To pay", value: inr(d.owe.pay), sub: `to ${d.owe.pay_n} parties` }] : []),
  ];

  return (
    <div className="flex flex-col gap-5">
      {sp.denied ? <Notice tone="danger">That page is only for the owner.</Notice> : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-tight">Dashboard</h1>
          <div className="mt-1 text-muted">{weekday(date)}, {dmy(date)}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form className="flex items-center gap-2" action="/">
            <label className="sr-only" htmlFor="d">Date</label>
            <input id="d" name="date" type="date" defaultValue={date} max={today} className="h-11 rounded-xl border border-[#D4CEC0] bg-white px-3" />
            <button className="min-h-11 cursor-pointer rounded-xl border border-[#D4CEC0] bg-white px-4 font-semibold">View</button>
          </form>
          {owner ? <LinkBtn href="/purchases/new" variant="outline">Record purchase</LinkBtn> : null}
          <LinkBtn href="/sales/new"><Icon name="plus" />New sale</LinkBtn>
        </div>
      </div>

      {alerts.length ? (
        <section aria-label="Needs attention" className="rounded-[14px] border border-warn-line bg-warn-bg px-5 py-1.5">
          {alerts.map((a, i) => (
            <div key={a.title} className={`flex flex-wrap items-center gap-3 py-3 ${i < alerts.length - 1 ? "border-b border-warn-line" : ""}`}>
              <span className="text-[#8A4F0A]"><Icon name="alert" size={20} /></span>
              <div className="min-w-0 flex-[1_1_320px]">
                <div className="font-semibold text-[#4A2B05]">{a.title}</div>
                <div className="text-[13px] text-warn-ink">{a.body}</div>
              </div>
              <Link href={a.href} className="inline-flex min-h-9 items-center rounded-[10px] border border-[#D9B26A] bg-white px-3.5 text-[13px] font-semibold text-[#6A3C05] no-underline">{a.cta}</Link>
            </div>
          ))}
        </section>
      ) : null}

      <section aria-label="Key figures" className="flex flex-wrap gap-4">
        {kpis.map((k) => (
          <div key={k.label} className="flex flex-[1_1_220px] flex-col gap-1.5 rounded-[14px] border border-line bg-white px-5 py-[18px]">
            <span className="text-[13px] font-semibold text-muted">{k.label}</span>
            <span className="tnum text-[30px] font-bold leading-[1.1] tracking-tight">{k.value}</span>
            <span className="text-[13px] text-muted">{k.sub}</span>
          </div>
        ))}
      </section>

      <section className="flex flex-wrap items-stretch gap-4">
        <Card className="min-w-0 flex-[2_1_460px]">
          <CardTitle right={<span className="text-[13px] text-muted">Last {d.bars.length} selling days</span>}>Daily sales</CardTitle>
          <div className="mt-4 flex h-[230px] items-end gap-2">
            {d.bars.map((b, i) => (
              <div key={b.d} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
                <span className="tnum text-[12px] text-muted">{Math.round(b.v / 1000)}k</span>
                <div className="w-full max-w-[38px] rounded-t-lg rounded-b-[3px]" style={{ height: Math.max(4, (b.v / maxBar) * 160), background: i === d.bars.length - 1 ? "#1F5D3A" : "#C6D6CB" }} />
                <span className="whitespace-nowrap text-[12px] text-muted">{dmyShort(b.d).replace(/ \w+$/, "")}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5">
          <CardTitle right={<span className="text-[13px] text-muted">1 to {Number(date.slice(8))} {monthName.slice(0, 3)}</span>}>{monthName} so far</CardTitle>
          <div>
            <div className="text-[13px] text-muted">Sales, {d.month.n} invoices</div>
            <div className="tnum text-[26px] font-bold tracking-tight">{inr(d.month.total)}</div>
            <div className="text-[13px] text-muted">{prevName} full month: {inr(d.prev.total)}</div>
          </div>
          <div className="border-t border-[#EEEBE3] pt-3.5">
            <div className="text-[13px] text-muted">Money received</div>
            <div className="tnum text-[26px] font-bold tracking-tight">{inr(monthMoneyTotal)}</div>
            <div className="mt-2.5 flex h-3 overflow-hidden rounded-full bg-[#EEEBE3]">
              <div className="bg-brand" style={{ width: `${cashPct}%` }} />
              <div className="bg-[#D9A441]" style={{ width: `${upiPct}%` }} />
            </div>
            <div className="mt-2.5 flex flex-wrap justify-between gap-1.5 text-[13px]">
              <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-brand" />Cash {inr(d.monthMoney.cash)}</span>
              <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-[#D9A441]" />UPI {inr(d.monthMoney.upi)}</span>
            </div>
          </div>
        </Card>
      </section>

      <section className="flex flex-wrap items-stretch gap-4">
        <Card className="min-w-0 flex-[2_1_460px]">
          <CardTitle right={<Link href="/sales" className="text-[13px] font-semibold">View all sales</Link>}>Recent invoices</CardTitle>
          <div className="overflow-x-auto">
            <div className="min-w-[540px]">
              {d.recent.map((r) => {
                const status = r.balance <= 0.5 ? ["Paid", "ok"] : r.paid > 0 ? ["Part paid", "warn"] : ["Due", "due"];
                return (
                  <div key={r.id} className="flex items-center gap-3 border-t border-[#F2EFE8] py-2">
                    <span className="tnum w-[52px] text-muted">{r.number}</span>
                    <Link href={`/sales/${r.id}`} className="min-w-0 flex-1 no-underline text-ink">
                      <div className="font-semibold">{r.party ?? "Cash sale"}</div>
                      <div className="truncate text-[13px] text-muted">{r.items}</div>
                    </Link>
                    <span className="tnum w-24 text-right font-semibold">{inr(r.total)}</span>
                    <span className="flex w-[92px] justify-center"><Chip tone={status[1] as "ok" | "warn" | "due"}>{status[0]}</Chip></span>
                    <Link href={`/sales/${r.id}?print=1`} aria-label={`Print invoice ${r.number}`} className="flex size-11 items-center justify-center rounded-[10px] text-brand"><Icon name="printer" /></Link>
                  </div>
                );
              })}
              {d.recent.length === 0 ? <div className="py-6 text-center text-muted">No invoices yet.</div> : null}
            </div>
          </div>
        </Card>
        <Card className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5">
          <CardTitle right={<Link href="/parties?tab=collect" className="text-[13px] font-semibold">All {d.owe.collect_n}</Link>}>Who owes you</CardTitle>
          {d.debtors.map((p) => (
            <div key={p.id}>
              <div className="flex justify-between gap-2.5">
                <Link href={`/parties/${p.id}`} className="font-medium text-ink no-underline">{p.name}</Link>
                <span className="tnum font-semibold">{inr(p.balance)}</span>
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-[#EEEBE3]"><div className="h-1.5 rounded-full bg-[#C0392B]" style={{ width: `${(p.balance / d.debtors[0].balance) * 100}%` }} /></div>
            </div>
          ))}
          {owner && d.creditors.length ? (
            <div className="flex flex-col gap-2.5 border-t border-[#EEEBE3] pt-3.5">
              <div className="text-[13px] font-semibold text-muted">You owe</div>
              {d.creditors.map((c) => (
                <div key={c.id} className="flex justify-between gap-2.5">
                  <Link href={`/parties/${c.id}`} className="font-medium text-ink no-underline">{c.name}</Link>
                  <span className="tnum font-semibold">{inr(c.balance)}</span>
                </div>
              ))}
            </div>
          ) : null}
        </Card>
      </section>

      <section className="flex flex-wrap items-stretch gap-4">
        <Card className="flex min-w-0 flex-[1_1_340px] flex-col gap-3.5">
          <CardTitle right={<span className="text-[13px] text-muted">By sales value</span>}>Top items this month</CardTitle>
          {d.topItems.map((t) => (
            <div key={t.name}>
              <div className="flex justify-between gap-2.5"><span className="font-medium">{t.name}</span><span className="tnum font-semibold">{inr(t.amount)}</span></div>
              <div className="mt-1.5 h-1.5 rounded-full bg-[#EEEBE3]"><div className="h-1.5 rounded-full bg-brand" style={{ width: `${(t.amount / d.topItems[0].amount) * 100}%` }} /></div>
              <div className="mt-1 text-[12px] text-muted">{num(t.qty)} {t.unit} sold</div>
            </div>
          ))}
          {d.topItems.length === 0 ? <div className="text-muted">No sales this month yet.</div> : null}
        </Card>
        <Card className="flex min-w-0 flex-[1_1_340px] flex-col gap-3.5">
          <CardTitle right={<Link href="/items?filter=negative" className="text-[13px] font-semibold">{d.neg} below zero</Link>}>Stock watch</CardTitle>
          <div className="text-[13px] text-muted">Stock goes below zero when sales are billed but the purchase was never entered.</div>
          {d.negWorst.map((w) => (
            <div key={w.name} className="flex items-center justify-between gap-2.5 rounded-[10px] bg-danger-soft px-3 py-2">
              <span className="font-medium">{w.name}</span>
              <span className="tnum font-bold text-danger">{num(w.stock)} {w.unit}</span>
            </div>
          ))}
          {d.neg === 0 ? <div className="text-brand">All items are at or above zero.</div> : null}
        </Card>
        {owner ? (
          <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-3 rounded-[14px] bg-side p-5 text-white">
            <div className="flex items-center gap-2.5"><span className="text-[#E9B25A]"><Icon name="chat" size={20} /></span><h2 className="text-[16px] font-semibold">Daily WhatsApp report</h2></div>
            <div className="text-[13px] text-side-text">Sales, money in, purchases, expenses and stock alerts, ready to send every night.</div>
            <Link href="/whatsapp" className="mt-auto inline-flex min-h-11 items-center justify-center rounded-xl bg-white font-semibold text-side no-underline">Preview tonight&apos;s report</Link>
          </div>
        ) : null}
      </section>
    </div>
  );
}
