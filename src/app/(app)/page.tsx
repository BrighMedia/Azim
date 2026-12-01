import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { loadDashboard } from "@/lib/dashboard";
import { dmy, dmyShort, inr, num, todayIST, weekday } from "@/lib/format";
import { saleStatus } from "@/lib/billing";
import { hideAlert, showAllAlerts } from "@/app/actions/alerts";
import { Card, CardTitle, Chip, Icon, LinkBtn, Notice } from "@/components/ui";
import { QuickLink } from "@/components/QuickView";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ date?: string; denied?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const today = todayIST();
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;
  const owner = s.role === "owner";
  const d = await loadDashboard(date, s.id);

  const gapDays = (from: string | null) => (from ? Math.round((Date.parse(date) - Date.parse(from)) / 86400000) : null);
  const alerts: { key: string; title: string; body: string; cta: string; href: string }[] = [];
  const pg = gapDays(d.last.purchase);
  if (owner && (pg === null || pg > 7)) {
    alerts.push({ key: "purchase", title: d.last.purchase ? `No purchase entered since ${dmy(d.last.purchase)}` : "No purchase entered yet", body: "Stock and profit are only right when purchases are entered.", cta: "Add purchase", href: "/purchases/quick" });
  }
  if (d.neg.n > 0) {
    alerts.push({ key: "negstock", title: `${d.neg.n} items are below zero stock`, body: d.neg.worst ? `Biggest gap: ${d.neg.worst}, ${num(-(d.neg.worst_qty ?? 0))} ${d.neg.worst_unit} short.` : "", cta: "Count stock", href: "/items/count" });
  }
  if (d.ph.with_phone < d.ph.total * 0.5) {
    alerts.push({ key: "phones", title: `${d.ph.total - d.ph.with_phone} parties have no phone number`, body: "Needed for WhatsApp reminders.", cta: "Add numbers", href: "/reminders" });
  }
  const isHidden = (k: string) => d.hidden.some((h) => h.key === k && h.hidden_until >= today);
  const visible = alerts.filter((a) => !isHidden(a.key));
  const hiddenCount = alerts.length - visible.length;
  const shown = visible.slice(0, 2);

  const maxBar = Math.max(1, ...d.bars.map((b) => b.v));
  const monthMoney = d.month.cash + d.month.upi;
  const cashPct = monthMoney ? (d.month.cash / monthMoney) * 100 : 0;
  const monthName = new Date(date + "T00:00:00Z").toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
  const isToday = date === today;

  const kpis = [
    { label: isToday ? "Sales today" : `Sales, ${dmyShort(date)}`, value: inr(d.today.total), sub: `${d.today.n} estimates`, href: `/sales?from=${date}&to=${date}` },
    { label: "Money received", value: inr(d.money.total), sub: `Cash ${inr(d.money.cash)} · UPI ${inr(d.money.upi)}`, href: "/day-close" },
    { label: "To collect", value: inr(d.owe.collect), sub: `from ${d.owe.collect_n} parties`, href: "/parties?tab=collect" },
    ...(owner ? [{ label: "To pay", value: inr(d.owe.pay), sub: `to ${d.owe.pay_n} parties`, href: "/parties?tab=pay" }] : []),
  ];

  return (
    <div className="flex flex-col gap-5">
      {sp.denied ? <Notice tone="danger">That page is only for the owner.</Notice> : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[26px] font-bold leading-tight tracking-tight sm:text-[28px]">Home</h1>
          <div className="mt-0.5 text-muted">{weekday(date)}, {dmy(date)}</div>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <form className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none" action="/">
            <label className="sr-only" htmlFor="d">Date</label>
            <input id="d" name="date" type="date" defaultValue={date} max={today} className="h-11 min-w-0 flex-1 rounded-xl border border-[#D4CEC0] bg-white px-3 sm:flex-none" />
            <button className="min-h-11 cursor-pointer rounded-xl border border-[#D4CEC0] bg-white px-4 font-semibold">Go</button>
          </form>
          <LinkBtn href="/sales/new" className="max-md:hidden"><Icon name="plus" />New sale</LinkBtn>
        </div>
      </div>

      {shown.length ? (
        <section aria-label="To do" className="rounded-[14px] border border-warn-line bg-warn-bg px-4 py-1 sm:px-5">
          {shown.map((a, i) => (
            <div key={a.key} className={`flex flex-wrap items-center gap-x-3 gap-y-2 py-3 ${i < shown.length - 1 ? "border-b border-warn-line" : ""}`}>
              <div className="min-w-0 flex-[1_1_220px]">
                <div className="font-semibold text-[#4A2B05]">{a.title}</div>
                {a.body ? <div className="text-[13px] text-warn-ink">{a.body}</div> : null}
              </div>
              <div className="flex items-center gap-2">
                <Link href={a.href} className="inline-flex min-h-11 items-center rounded-[10px] border border-[#D9B26A] bg-white px-4 text-[14px] font-semibold text-[#6A3C05] no-underline">{a.cta}</Link>
                <details className="relative">
                  <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-[10px] px-3 text-[14px] font-semibold text-warn-ink">Hide</summary>
                  <div className="absolute right-0 z-10 mt-1 flex w-52 flex-col gap-1 rounded-xl border border-line bg-white p-1.5 shadow-lg">
                    <form action={hideAlert}><input type="hidden" name="key" value={a.key} /><input type="hidden" name="days" value="14" /><button className="min-h-11 w-full cursor-pointer rounded-lg border-0 bg-transparent px-3 text-left text-[14px] font-medium text-ink hover:bg-[#F2EFE8]">Hide for 2 weeks</button></form>
                    <form action={hideAlert}><input type="hidden" name="key" value={a.key} /><input type="hidden" name="days" value="0" /><button className="min-h-11 w-full cursor-pointer rounded-lg border-0 bg-transparent px-3 text-left text-[14px] font-medium text-ink hover:bg-[#F2EFE8]">Hide for good</button></form>
                  </div>
                </details>
              </div>
            </div>
          ))}
        </section>
      ) : null}
      {hiddenCount > 0 ? (
        <form action={showAllAlerts} className="-mt-2"><button className="min-h-11 cursor-pointer border-0 bg-transparent p-0 text-[13px] font-semibold text-brand underline">Show {hiddenCount} hidden {hiddenCount === 1 ? "warning" : "warnings"}</button></form>
      ) : null}

      <section aria-label="Key figures" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => (
          <Link key={k.label} href={k.href} className="flex flex-col gap-1 rounded-[14px] border border-line bg-white p-4 text-ink no-underline sm:p-5">
            <span className="text-[13px] font-semibold text-muted">{k.label}</span>
            <span className="tnum text-[22px] font-bold leading-[1.1] tracking-tight sm:text-[28px]">{k.value}</span>
            <span className="text-[12px] text-muted sm:text-[13px]">{k.sub}</span>
          </Link>
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardTitle right={<span className="text-[13px] text-muted">Last {d.bars.length} selling days</span>}>Daily sales</CardTitle>
          <div className="mt-3 flex h-[200px] items-end gap-1.5 sm:gap-2">
            {d.bars.map((b, i) => (
              <div key={b.d} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                <span className="tnum text-[11px] text-muted sm:text-[12px]">{Math.round(b.v / 1000)}k</span>
                <div className="w-full max-w-[34px] rounded-t-md rounded-b-[3px]" style={{ height: Math.max(4, (b.v / maxBar) * 130), background: i === d.bars.length - 1 ? "#1F5D3A" : "#C6D6CB" }} />
                <span className="whitespace-nowrap text-[11px] text-muted sm:text-[12px]">{dmyShort(b.d).replace(/ \w+$/, "")}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card className="flex flex-col gap-3">
          <CardTitle>{monthName} so far</CardTitle>
          <div>
            <div className="text-[13px] text-muted">Sales ({d.month.n} estimates)</div>
            <div className="tnum text-[24px] font-bold tracking-tight">{inr(d.month.total)}</div>
            <div className="text-[13px] text-muted">Last month: {inr(d.prev.total)}</div>
          </div>
          <div className="border-t border-[#EEEBE3] pt-3">
            <div className="text-[13px] text-muted">Money received</div>
            <div className="tnum text-[24px] font-bold tracking-tight">{inr(monthMoney)}</div>
            <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-[#EEEBE3]"><div className="bg-brand" style={{ width: `${cashPct}%` }} /><div className="bg-[#D9A441]" style={{ width: `${100 - cashPct}%` }} /></div>
            <div className="mt-2 flex justify-between text-[13px]"><span>Cash {inr(d.month.cash)}</span><span>UPI {inr(d.month.upi)}</span></div>
          </div>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardTitle right={<Link href="/sales" className="text-[13px] font-semibold">All sales</Link>}>Latest estimates</CardTitle>
          {d.recent.map((r) => {
            const status = saleStatus(r.due, r.paid, r.balance);
            return (
              <QuickLink key={r.id} kind="bill" id={r.id} href={`/sales/${r.id}`} summary={{ title: `Estimate ${r.number}`, sub: `${r.party ?? "Cash sale"} · ${dmy(r.txn_date)}`, amount: inr(r.total), amountTone: status.tone === "due" ? "due" : status.tone === "warn" ? "warn" : "", chip: status.label }} className="flex min-h-14 items-center gap-3 border-t border-[#F2EFE8] py-2 text-ink no-underline">
                <span className="tnum w-12 text-muted">{r.number}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">{r.party ?? "Cash sale"}</span>
                <span className="tnum font-semibold">{inr(r.total)}</span>
                <Chip tone={status.tone}>{status.label}</Chip>
              </QuickLink>
            );
          })}
        </Card>
        <Card>
          <CardTitle right={<Link href="/parties?tab=collect" className="text-[13px] font-semibold">All {d.owe.collect_n}</Link>}>Who owes you</CardTitle>
          {d.debtors.map((p) => (
            <QuickLink key={p.id} kind="party" id={p.id} href={`/parties/${p.id}`} summary={{ title: p.name, sub: p.phone ?? "No phone number", amount: inr(p.balance), amountTone: "due" }} className="block min-h-14 border-t border-[#F2EFE8] py-2 text-ink no-underline">
              <div className="flex justify-between gap-2"><span className="truncate font-medium">{p.name}</span><span className="tnum font-semibold text-danger">{inr(p.balance)}</span></div>
              <div className="mt-1.5 h-1.5 rounded-full bg-[#EEEBE3]"><div className="h-1.5 rounded-full bg-[#C0392B]" style={{ width: `${(p.balance / d.debtors[0].balance) * 100}%` }} /></div>
            </QuickLink>
          ))}
        </Card>
      </section>
    </div>
  );
}
