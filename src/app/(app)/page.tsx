import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { loadDashboard } from "@/lib/dashboard";
import { dmy, inr, todayIST, weekday } from "@/lib/format";
import { hideAlert, showAllAlerts } from "@/app/actions/alerts";
import { Icon, Notice } from "@/components/ui";
import { QuickLink } from "@/components/QuickView";
import SalesChart from "@/components/SalesChart";

const pct = (a: number, b: number) => (b > 0 ? ((a / b - 1) * 100) : null);
const trend = (v: number | null) => (v === null ? null : `${v >= 0 ? "↗ +" : "↘ "}${v.toFixed(1)}%`);
const initials = (n: string) => n.replace(/[^A-Za-z ]/g, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";
const ACT: Record<string, { label: string; icon: string; box: string; tone: string }> = {
  sale: { label: "estimate", icon: "receipt", box: "bg-brand-soft text-brand", tone: "text-brand" },
  payment_in: { label: "paid you", icon: "cash", box: "bg-ok-soft text-money", tone: "text-ok" },
  payment_out: { label: "was paid", icon: "cash", box: "bg-buy-soft text-buy", tone: "text-buy" },
  purchase: { label: "purchase", icon: "bag", box: "bg-buy-soft text-buy", tone: "text-buy" },
  expense: { label: "expense", icon: "wallet", box: "bg-plum-soft text-plum", tone: "text-plum" },
};

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ date?: string; denied?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const today = todayIST();
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;
  const owner = s.role === "owner";
  const d = await loadDashboard(date, s.id);
  const isToday = date === today;
  const monthName = new Date(date + "T00:00:00Z").toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
  const prevName = new Date(new Date(date.slice(0, 8) + "01T00:00:00Z").getTime() - 86400000).toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
  const collected = d.month.cash + d.month.upi;
  const cashShare = collected ? Math.round((d.month.cash / collected) * 100) : 0;
  const isHidden = (k: string) => d.hidden.some((h) => h.key === k && h.hidden_until >= today);
  const hiddenCount = d.hidden.filter((h) => h.hidden_until >= today).length;
  const gap = d.last_purchase ? Math.round((Date.parse(date) - Date.parse(d.last_purchase)) / 86400000) : null;
  const profitReady = d.costs.sold > 0 && d.costs.with_cost / d.costs.sold >= 0.5;

  const hero = [
    { label: isToday ? "Today's sales" : `Sales on ${dmy(date)}`, value: inr(d.today.total), sub: `${d.today.n} estimates billed`, icon: "receipt", href: `/sales?from=${date}&to=${date}` },
    { label: "Money received", value: inr(d.money.total), sub: `Cash ${inr(d.money.cash)} · UPI ${inr(d.money.upi)}`, icon: "cash", href: "/day-close" },
    { label: "To collect", value: inr(d.owe.collect), sub: `from ${d.owe.collect_n} parties`, icon: "users", href: "/parties?tab=collect" },
    ...(owner
      ? [{ label: "You owe suppliers", value: inr(d.owe.pay), sub: `to ${d.owe.pay_n} parties`, icon: "truck", href: "/parties?tab=pay" }]
      : [{ label: "Estimates this month", value: String(d.month.n), sub: monthName, icon: "receipt", href: "/sales" }]),
  ];

  const salesCh = pct(d.month.total, d.prev.total_td);
  const collCh = pct(collected, d.prev.collected_td);
  const sameDay = `1–${Number(date.slice(8, 10))} ${prevName.slice(0, 3)}`;
  const stats = [
    { icon: "receipt", box: "bg-brand-soft text-brand", chip: trend(salesCh), chipTone: (salesCh ?? 0) >= 0 ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger",
      value: inr(d.month.total), label: "Sales this month", sub: `${d.month.n} estimates in ${monthName}`,
      barLabel: `Compared with ${sameDay}`, barValue: d.prev.total_td ? `${Math.round((d.month.total / d.prev.total_td) * 100)}%` : "—", bar: d.prev.total_td ? Math.min(100, (d.month.total / d.prev.total_td) * 100) : 0, barColor: "from-brand to-[#3B82F6]",
      footLabel: `All of ${prevName}`, footValue: inr(d.prev.total), href: "/sales" },
    { icon: "cash", box: "bg-ok-soft text-money", chip: trend(collCh), chipTone: (collCh ?? 0) >= 0 ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger",
      value: inr(collected), label: "Money received", sub: `${monthName}, cash and UPI`, barLabel: "Paid in cash", barValue: `${cashShare}%`, bar: cashShare, barColor: "from-money to-[#34D399]",
      footLabel: "UPI", footValue: inr(d.month.upi), href: "/payments" },
    { icon: "box", box: "bg-buy-soft text-buy", chip: `${d.stock.below_zero} below zero`, chipTone: d.stock.below_zero ? "bg-danger-soft text-danger" : "bg-warn-bg text-warn-ink",
      value: inr(d.stock.value), label: "Stock value", sub: `${d.stock.in_stock} items in stock, at cost`, barLabel: "Items with a cost price", barValue: `${d.stock.with_cost} of ${d.stock.in_stock}`,
      bar: d.stock.in_stock ? (d.stock.with_cost / d.stock.in_stock) * 100 : 0, barColor: "from-buy to-[#FB923C]", footLabel: "Last purchase", footValue: d.last_purchase ? dmy(d.last_purchase) : "None", href: "/items" },
    ...(owner ? [{ icon: "trend", box: "bg-plum-soft text-plum", chip: profitReady ? "Ready" : "Needs prices", chipTone: "bg-plum-soft text-plum",
      value: profitReady ? "See report" : "Not ready", label: "Profit this month", sub: profitReady ? "Estimated from cost prices" : "Add cost prices to see profit",
      barLabel: "Items sold with a cost", barValue: `${d.costs.with_cost} of ${d.costs.sold}`, bar: d.costs.sold ? (d.costs.with_cost / d.costs.sold) * 100 : 0, barColor: "from-plum to-[#A78BFA]",
      footLabel: "Missing cost prices", footValue: `${d.costs.sold - d.costs.with_cost} items`, href: "/reports?t=profit" }] : []),
  ];

  const actions = [
    { label: "New sale", sub: "Bill and print", icon: "plus", href: "/sales/new", bg: "from-[#1E63B5] to-[#174C8A]" },
    { label: "Receive payment", sub: "Cash or UPI", icon: "wallet", href: "/payments/new?dir=in", bg: "from-money to-ok" },
    ...(owner ? [
      { label: "Add purchase", sub: "Stock coming in", icon: "bag", href: "/purchases/quick", bg: "from-buy to-[#C2410C]" },
      { label: "Reports", sub: "Sales, profit, dues", icon: "chart", href: "/reports", bg: "from-plum to-[#6D28D9]" },
    ] : [
      { label: "Parties", sub: "Balances and history", icon: "users", href: "/parties", bg: "from-buy to-[#C2410C]" },
      { label: "Stock", sub: "What is in stock", icon: "box", href: "/items", bg: "from-plum to-[#6D28D9]" },
    ]),
  ];

  type Pend = { key: string; title: string; count: string; body: string; cta: string; href: string; icon: string; card: string; badge: string; btn: string };
  const pending: Pend[] = [];
  if (d.owe.collect_n > 0 && !isHidden("dues")) pending.push({ key: "dues", title: "Collect dues", count: String(d.owe.collect_n), body: `${d.owe.collect_n} parties owe you ${inr(d.owe.collect)}. Send each a polite WhatsApp reminder in one tap.`, cta: "Send reminders", href: "/reminders", icon: "chat", card: "from-[#FFF7ED] to-[#FFEDD5] border-[#FED7AA]", badge: "bg-buy", btn: "bg-[#C2410C]" });
  if (owner && d.costs.sold - d.costs.with_cost > 0 && !isHidden("costs")) pending.push({ key: "costs", title: "Cost prices missing", count: String(d.costs.sold - d.costs.with_cost), body: `${d.costs.sold - d.costs.with_cost} of the ${d.costs.sold} items sold this month have no cost price, so profit cannot be worked out yet.`, cta: "Add cost prices", href: "/reports?t=profit", icon: "tag", card: "from-[#EFF6FF] to-[#DBEAFE] border-[#BFDBFE]", badge: "bg-brand", btn: "bg-brand" });
  if (d.owe.nophone_n > 0 && !isHidden("phones")) pending.push({ key: "phones", title: "Phone numbers missing", count: String(d.owe.nophone_n), body: `${d.owe.nophone_n} of the parties who owe you have no phone number, so reminders cannot reach them.`, cta: "Add numbers", href: "/reminders", icon: "phone", card: "from-[#FEF2F2] to-[#FEE2E2] border-[#FECACA]", badge: "bg-[#DC2626]", btn: "bg-danger" });
  if (owner && (gap === null || gap > 7) && !isHidden("purchase")) pending.push({ key: "purchase", title: "Purchases not entered", count: gap === null ? "!" : gap > 99 ? "99+" : `${gap}d`, body: d.last_purchase ? `The last purchase was entered on ${dmy(d.last_purchase)}. Stock and profit are only right when purchases are entered.` : "No purchase has been entered yet.", cta: "Add purchase", href: "/purchases/quick", icon: "bag", card: "from-[#F5F3FF] to-[#EDE9FE] border-[#DDD6FE]", badge: "bg-plum", btn: "bg-plum" });
  if (d.stock.below_zero > 0 && !isHidden("negstock")) pending.push({ key: "negstock", title: "Stock below zero", count: String(d.stock.below_zero), body: `${d.stock.below_zero} items show less than zero. Count them or enter the missing purchase.`, cta: "Count stock", href: "/items/count", icon: "box", card: "from-[#FFF7ED] to-[#FFEDD5] border-[#FED7AA]", badge: "bg-buy", btn: "bg-[#C2410C]" });

  return (
    <div className="flex flex-col gap-6">
      {sp.denied ? <Notice tone="danger">That page is only for the owner.</Notice> : null}

      <section className="hero rounded-[22px] p-5 shadow-[0_12px_30px_rgba(23,76,138,0.22)] sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-[24px] font-extrabold tracking-tight sm:text-[30px]">Welcome back, S.S Tradings</h1>
              <span className="glass rounded-full px-3 py-1 text-[13px] font-medium">{weekday(date)}, {dmy(date)}</span>
            </div>
            <p className="mt-1.5 text-[15px] text-[#DCE8F8]">{isToday ? "Here is how the shop is doing today" : `Showing ${dmy(date)}`}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
          {owner ? <Link href="/whatsapp" className="glass inline-flex min-h-11 items-center gap-2 rounded-xl px-4 font-semibold text-white no-underline hover:bg-white/20"><Icon name="chat" size={17} />Send day summary</Link> : null}
          <form action="/" className="flex items-center gap-2">
            <label className="sr-only" htmlFor="d">Show another day</label>
            <input id="d" name="date" type="date" defaultValue={date} max={today} className="glass h-11 rounded-xl px-3 text-white [color-scheme:dark]" />
            <button className="glass min-h-11 cursor-pointer rounded-xl px-4 font-semibold text-white">Go</button>
          </form>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          {hero.map((h) => (
            <Link key={h.label} href={h.href} className="glass flex min-w-0 flex-col gap-1 rounded-2xl p-3.5 text-white no-underline hover:bg-white/15 sm:p-4">
              <span className="flex items-center gap-2.5"><span className="hidden size-8 items-center justify-center rounded-[10px] bg-white/20 sm:flex"><Icon name={h.icon} size={17} /></span><span className="text-[13px] text-[#E3ECF8]">{h.label}</span></span>
              <span className="tnum mt-1 truncate text-[21px] font-extrabold tracking-tight sm:text-[28px]">{h.value}</span>
              <span className="truncate text-[12px] text-[#CFDDF2] sm:text-[13px]">{h.sub}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((c) => (
          <Link key={c.label} href={c.href} className="card-shadow flex flex-col rounded-[18px] border border-line bg-white p-5 text-ink no-underline hover:border-[#C9D5E6]">
            <span className="mb-3 flex items-center justify-between">
              <span className={`flex size-11 items-center justify-center rounded-xl ${c.box}`}><Icon name={c.icon} size={20} /></span>
              {c.chip ? <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${c.chipTone}`}>{c.chip}</span> : null}
            </span>
            <span className="tnum text-[26px] font-extrabold tracking-tight">{c.value}</span>
            <span className="text-[14px] font-semibold text-[#334155]">{c.label}</span>
            <span className="text-[13px] text-muted">{c.sub}</span>
            <span className="mt-3.5 flex justify-between text-[12px] text-[#475569]"><span>{c.barLabel}</span><span className="font-semibold">{c.barValue}</span></span>
            <span className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#EEF2F7]"><span className={`block h-full rounded-full bg-gradient-to-r ${c.barColor}`} style={{ width: `${c.bar}%` }} /></span>
            <span className="mt-3 flex justify-between border-t border-[#F1F4F9] pt-2.5 text-[12px] text-muted"><span>{c.footLabel}</span><span className="font-semibold text-[#334155]">{c.footValue}</span></span>
          </Link>
        ))}
      </section>

      <section className="flex flex-wrap items-start gap-5">
        <div className="card-shadow min-w-0 flex-[2_1_560px] rounded-[18px] border border-line bg-white p-5 sm:p-6"><SalesChart months={d.months} days={d.days} /></div>
        <div className="card-shadow min-w-0 flex-[1_1_320px] rounded-[18px] border border-line bg-white p-5 sm:p-6">
          <div className="flex items-start justify-between">
            <div><h2 className="text-[18px] font-bold tracking-tight">Latest activity</h2><p className="mt-0.5 text-[13px] text-muted">Tap any entry to open it</p></div>
            <span className="flex items-center gap-1.5 text-[12px] font-semibold text-ok"><span className="size-2 rounded-full bg-[#10B981]" />Live</span>
          </div>
          <div className="mt-2 flex flex-col">
            {d.activity.map((a) => {
              const m = ACT[a.kind] ?? ACT.sale;
              const who = a.party ?? (a.kind === "expense" ? "Expense" : "Cash sale");
              const what = a.kind === "sale" ? `estimate ${a.number ?? ""}` : a.kind === "purchase" ? `purchase ${a.number ?? ""}` : m.label;
              const inner = (
                <>
                  <span className={`flex size-9 shrink-0 items-center justify-center rounded-[10px] ${m.box}`}><Icon name={m.icon} size={16} /></span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-[14px]"><b className="font-semibold">{who}</b> {what}</span>
                    <span className={`tnum text-[14px] font-bold ${m.tone}`}>{inr(a.amount)}{a.mode && a.kind !== "sale" ? ` ${a.mode}` : ""}</span>
                    <span className="text-[12px] text-muted">{dmy(a.txn_date)}</span>
                  </span>
                </>
              );
              const cls = "flex gap-3 border-b border-[#F1F4F9] py-3 text-ink no-underline last:border-0";
              if (a.kind === "sale" || (a.kind === "purchase" && owner)) {
                return <QuickLink key={a.id} kind="bill" id={a.id} href={`/${a.kind === "sale" ? "sales" : "purchases"}/${a.id}`} summary={{ title: `${a.kind === "sale" ? "Estimate" : "Purchase"} ${a.number ?? a.id}`, sub: `${who} · ${dmy(a.txn_date)}`, amount: inr(a.amount) }} className={cls}>{inner}</QuickLink>;
              }
              if (a.party_id) return <QuickLink key={a.id} kind="party" id={a.party_id} href={`/parties/${a.party_id}`} summary={{ title: who }} className={cls}>{inner}</QuickLink>;
              return <div key={a.id} className={cls}>{inner}</div>;
            })}
            {d.activity.length === 0 ? <div className="py-8 text-center text-muted">Nothing yet.</div> : null}
          </div>
          <Link href="/sales" className="mt-3 block text-center text-[14px] font-semibold no-underline">See all sales</Link>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="card-shadow rounded-[18px] border border-line bg-white p-5 sm:p-6">
          <h2 className="text-[18px] font-bold tracking-tight">Quick actions</h2>
          <p className="mb-4 mt-0.5 text-[13px] text-muted">What you do most</p>
          <div className="grid grid-cols-2 gap-3 sm:gap-3.5">
            {actions.map((q) => (
              <Link key={q.label} href={q.href} className={`relative flex min-h-[118px] flex-col overflow-hidden rounded-2xl bg-gradient-to-br ${q.bg} p-4 text-white no-underline hover:brightness-110 sm:min-h-[126px]`}>
                <span className="absolute -right-6 -top-6 size-[90px] rounded-full bg-white/10" />
                <Icon name={q.icon} size={26} />
                <span className="mt-auto pt-4 text-[16px] font-bold">{q.label}</span>
                <span className="text-[13px] text-white/85">{q.sub}</span>
              </Link>
            ))}
          </div>
        </div>
        <div className="card-shadow rounded-[18px] border border-line bg-white p-5 sm:p-6">
          <div className="flex items-start justify-between">
            <div><h2 className="text-[18px] font-bold tracking-tight">Top customers</h2><p className="mt-0.5 text-[13px] text-muted">{monthName}, by sales</p></div>
            <Link href="/parties" className="text-[14px] font-semibold no-underline">All parties ›</Link>
          </div>
          <div className="mt-4 flex flex-col gap-2.5">
            {d.top.map((t, i) => {
              const av = ["from-[#F59E0B] to-[#D97706]", "from-[#64748B] to-[#475569]", "from-[#F97316] to-[#EA580C]", "from-[#3B82F6] to-brand", "from-[#10B981] to-money"][i % 5];
              const inner = (
                <>
                  <span className="relative shrink-0">
                    <span className={`flex size-11 items-center justify-center rounded-xl bg-gradient-to-br ${av} text-[15px] font-bold text-white`}>{initials(t.name)}</span>
                    <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full border border-line bg-white text-[11px] font-bold text-ink">{i + 1}</span>
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-[15px] font-semibold">{t.name}</span><span className="text-[12px] text-muted">{t.n} estimates</span></span>
                  <span className="tnum text-[16px] font-bold">{inr(t.v)}</span>
                </>
              );
              const cls = "flex items-center gap-3.5 rounded-2xl border border-[#EEF2F7] bg-[#F8FAFC] px-3.5 py-3 text-ink no-underline hover:border-[#C9D5E6]";
              return t.id ? <QuickLink key={t.name} kind="party" id={t.id} href={`/parties/${t.id}`} summary={{ title: t.name }} className={cls}>{inner}</QuickLink> : <div key={t.name} className={cls}>{inner}</div>;
            })}
            {d.top.length === 0 ? <div className="py-8 text-center text-muted">No sales this month yet.</div> : null}
          </div>
        </div>
      </section>

      {pending.length || hiddenCount ? (
        <section className="card-shadow rounded-[18px] border border-line bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="text-[18px] font-bold tracking-tight">Needs your attention</h2><p className="mt-0.5 text-[13px] text-muted">Clear these and the numbers above get more accurate</p></div>
            <div className="flex items-center gap-3">
              {hiddenCount ? <form action={showAllAlerts}><button className="min-h-10 cursor-pointer border-0 bg-transparent text-[13px] font-semibold text-brand underline">Show {hiddenCount} hidden</button></form> : null}
              {pending.length ? <span className="flex items-center gap-1.5 rounded-full bg-danger-soft px-3 py-1.5 text-[13px] font-semibold text-danger"><span className="size-2 rounded-full bg-[#EF4444]" />{pending.length} to do</span> : null}
            </div>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {pending.map((p) => (
              <div key={p.key} className={`flex flex-col rounded-2xl border bg-gradient-to-br p-5 ${p.card}`}>
                <div className="flex items-start justify-between">
                  <span className={`flex size-11 items-center justify-center rounded-xl text-white ${p.badge}`}><Icon name={p.icon} size={20} /></span>
                  <span className={`flex h-9 min-w-9 items-center justify-center rounded-full px-2.5 text-[15px] font-bold text-white ${p.badge}`}>{p.count}</span>
                </div>
                <h3 className="mb-1 mt-4 text-[17px] font-bold">{p.title}</h3>
                <p className="mb-4 text-[14px] leading-relaxed text-[#475569]">{p.body}</p>
                <div className="mt-auto flex items-center gap-2">
                  <Link href={p.href} className={`flex min-h-12 flex-1 items-center justify-center rounded-xl text-[15px] font-bold text-white no-underline ${p.btn}`}>{p.cta} ›</Link>
                  <form action={hideAlert}><input type="hidden" name="key" value={p.key} /><input type="hidden" name="days" value="14" /><button title="Hide for 2 weeks" className="min-h-12 cursor-pointer rounded-xl border border-black/10 bg-white/70 px-3 text-[13px] font-semibold text-[#475569]">Hide</button></form>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
