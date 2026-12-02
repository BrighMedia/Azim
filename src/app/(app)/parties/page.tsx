import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { dmy, inr } from "@/lib/format";
import { Btn, Card, Chip, Empty, Icon, inputCls, LinkBtn, PageHeader, Table, td, th } from "@/components/ui";

const AV = ["from-brand to-[#3B82F6]", "from-money to-[#34D399]", "from-buy to-[#FB923C]", "from-plum to-[#A78BFA]", "from-[#475569] to-[#94A3B8]"];
const ini = (n: string) => n.replace(/[^A-Za-z ]/g, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";
import Pager from "@/components/Pager";
import { QuickLink } from "@/components/QuickView";

type Row = { id: number; name: string; phone: string | null; balance: number; last: string | null };
const pSum = (r: Row) => ({ title: r.name, sub: r.phone ?? "No phone number", amount: r.balance > 0.5 ? inr(r.balance) : r.balance < -0.5 ? `You owe ${inr(-r.balance)}` : "₹0", amountTone: (r.balance > 0.5 ? "due" : r.balance < -0.5 ? "warn" : "") as "due" | "warn" | "" });

export default async function Parties({ searchParams }: { searchParams: Promise<{ q?: string; tab?: string; p?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const tab = sp.tab ?? "all";
  const page = Math.max(1, Number(sp.p) || 1);
  const PAGE = 40;
  const filt = sql`p.active
      ${q ? sql`and (p.name ilike ${"%" + q + "%"} or p.phone like ${"%" + q + "%"})` : sql``}
      ${tab === "collect" ? sql`and b.balance > 0.5` : tab === "pay" ? sql`and b.balance < -0.5` : tab === "nophone" ? sql`and coalesce(p.phone,'')=''` : sql``}`;
  const [{ rows, tot, counts }] = await sql<{ rows: Row[]; tot: { n: number; collect: number }; counts: { all: number; collect: number; pay: number; nophone: number; collect_sum: number; pay_sum: number } }[]>`
    select coalesce((select json_agg(x) from (
        select p.id, p.name, nullif(p.phone,'') phone, b.balance,
          (select max(txn_date) from transactions t where t.party_id=p.id and t.status<>'cancelled' and t.kind in ('sale','purchase','payment_in','payment_out')) last
        from parties p join v_party_balance b on b.party_id=p.id
        where ${filt}
        order by ${tab === "collect" ? sql`b.balance desc` : tab === "pay" ? sql`b.balance asc` : sql`p.name`} limit ${PAGE} offset ${(page - 1) * PAGE}) x), '[]'::json) rows,
      (select json_build_object('n', count(*), 'collect', coalesce(sum(b.balance) filter (where b.balance>0),0))
        from parties p join v_party_balance b on b.party_id=p.id where ${filt}) tot,
      (select json_build_object('all', count(*), 'collect', count(*) filter (where b.balance>0.5), 'pay', count(*) filter (where b.balance<-0.5),
         'nophone', count(*) filter (where coalesce(p.phone,'')=''), 'collect_sum', coalesce(sum(b.balance) filter (where b.balance>0.5),0), 'pay_sum', coalesce(-sum(b.balance) filter (where b.balance<-0.5),0))
        from parties p join v_party_balance b on b.party_id=p.id where p.active) counts`;
  const tabs = [["all", `All ${counts.all}`], ["collect", `To collect ${counts.collect}`], ...(s.role === "owner" ? [["pay", `To pay ${counts.pay}`]] : []), ["nophone", `No phone ${counts.nophone}`]];
  const collect = tot.collect;
  return (
    <div>
      <PageHeader title="Parties" sub={`${counts.collect} owe you ${inr(counts.collect_sum)}${s.role === "owner" ? ` · you owe ${counts.pay} suppliers ${inr(counts.pay_sum)}` : ""}`} actions={<LinkBtn href="/parties/new"><Icon name="plus" size={16} />Add party</LinkBtn>} />
      <Card className="mb-4">
        <form action="/parties" className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="tab" value={tab} />
          <input name="q" defaultValue={q} placeholder="Search by name or phone" aria-label="Search parties" className={`${inputCls} max-w-[360px]`} />
          <Btn type="submit" variant="outline">Search</Btn>
          <div className="ml-auto inline-flex gap-0.5 rounded-xl bg-[#E9EEF5] p-1">
            {tabs.map(([id, label]) => (
              <Link key={id} href={`/parties?tab=${id}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={`inline-flex min-h-10 items-center rounded-[9px] px-3.5 no-underline ${tab === id ? "bg-white font-semibold text-ink" : "font-medium text-[#475569]"}`}>{label}</Link>
            ))}
          </div>
        </form>
        {tab === "collect" ? <div className="mt-3 text-[13px] text-muted">Total to collect: <b className="text-ink">{inr(collect)}</b></div> : null}
      </Card>
      {rows.length === 0 ? <Card><Empty>No parties match.</Empty></Card> : (
        <>
          <div className="flex flex-col gap-2.5 md:hidden">
            {rows.map((r) => (
              <QuickLink key={r.id} kind="party" id={r.id} href={`/parties/${r.id}`} summary={pSum(r)} className="flex min-h-16 items-center justify-between gap-3 rounded-[14px] border border-line bg-white px-4 py-3 text-ink no-underline">
                <div className="flex min-w-0 items-center gap-3"><span className={`flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${AV[r.id % 5]} text-[13px] font-bold text-white`}>{ini(r.name)}</span><div className="min-w-0"><div className="truncate text-[16px] font-semibold">{r.name}</div><div className="text-[13px] text-muted">{r.phone ?? "No phone"}{r.last ? ` · ${dmy(r.last)}` : ""}</div></div></div>
                <div className="tnum shrink-0 text-right text-[16px] font-bold">{r.balance > 0.5 ? <span className="text-danger">{inr(r.balance)}</span> : r.balance < -0.5 ? <span className="text-warn-ink">You owe {inr(-r.balance)}</span> : <span className="text-muted">0</span>}</div>
              </QuickLink>
            ))}
          </div>
          <Card pad={false} className="hidden md:block">
            <Table min={560}>
              <thead><tr><th className={th}>Name</th><th className={th}>Phone</th><th className={th}>Last activity</th><th className={`${th} text-right`}>Balance</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.id} className="hover:bg-[#F8FAFC]">
                  <td className={td}><QuickLink kind="party" id={r.id} href={`/parties/${r.id}`} summary={pSum(r)} className="flex items-center gap-3 font-semibold text-ink no-underline"><span className={`flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${AV[r.id % 5]} text-[12px] font-bold text-white`}>{ini(r.name)}</span>{r.name}</QuickLink></td>
                  <td className={`${td} tnum`}>{r.phone ?? <span className="text-muted">None</span>}</td>
                  <td className={`${td} whitespace-nowrap text-muted`}>{r.last ? dmy(r.last) : ""}</td>
                  <td className={`${td} tnum text-right font-semibold`}>
                    {r.balance > 0.5 ? <span className="text-danger">{inr(r.balance)}</span> : r.balance < -0.5 ? <Chip tone="warn">You owe {inr(-r.balance)}</Chip> : <span className="text-muted">0</span>}
                  </td>
                </tr>
              ))}</tbody>
            </Table>
          </Card>
        </>
      )}
      <Pager base="/parties" params={{ q, tab }} page={page} pages={Math.max(1, Math.ceil(tot.n / PAGE))} />
    </div>
  );
}
