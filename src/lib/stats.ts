import { sql } from "./db";
import { addDays, todayIST } from "./format";
import type { Period } from "./period";

const S = sql`t.kind='sale' and t.status<>'cancelled'`;

/* ---------- Sales ---------- */
export async function salesStats(p: Period) {
  const [cur, prev, monthly, dow, customers, newRep, items, lapsed] = await Promise.all([
    sql<{ n: number; total: number }[]>`select count(*)::int n, coalesce(sum(total),0) total from transactions t where ${S} and txn_date between ${p.from} and ${p.to}`.then((r) => r[0]),
    sql<{ n: number; total: number }[]>`select count(*)::int n, coalesce(sum(total),0) total from transactions t where ${S} and txn_date between ${p.prevFrom} and ${p.prevTo}`.then((r) => r[0]),
    sql<{ m: string; v: number; n: number }[]>`
      select to_char(date_trunc('month', txn_date), 'YYYY-MM') m, sum(total) v, count(*)::int n from transactions t
      where ${S} and txn_date >= (date_trunc('month', ${p.to}::date) - interval '11 months') and txn_date <= ${p.to} group by 1 order by 1`,
    sql<{ dow: number; v: number }[]>`
      select extract(isodow from d)::int dow, avg(v) v from (select txn_date d, sum(total) v from transactions t where ${S} and txn_date between ${p.from} and ${p.to} group by txn_date) x group by 1 order by 1`,
    sql<{ id: number | null; name: string; n: number; total: number }[]>`
      select p.id, coalesce(p.name,'Cash sales') name, count(*)::int n, sum(t.total) total from transactions t left join parties p on p.id=t.party_id
      where ${S} and t.txn_date between ${p.from} and ${p.to} group by p.id, p.name order by total desc limit 10`,
    sql<{ new_c: number; repeat_c: number }[]>`
      select count(*) filter (where first_sale >= ${p.from})::int new_c, count(*) filter (where first_sale < ${p.from})::int repeat_c from (
        select party_id, min(txn_date) first_sale from transactions t where ${S} and party_id is not null
        group by party_id having max(txn_date) between ${p.from} and ${p.to}) x`.then((r) => r[0]),
    sql<{ name: string; unit: string; qty: number; amount: number }[]>`
      select i.name, i.unit, sum(l.qty * l.factor) qty, sum(l.amount) amount from txn_lines l join transactions t on t.id=l.txn_id join items i on i.id=l.item_id
      where ${S} and t.txn_date between ${p.from} and ${p.to} group by i.id, i.name, i.unit order by amount desc limit 10`,
    sql<{ id: number; name: string; last: string; year_total: number }[]>`
      select p.id, p.name, max(t.txn_date) last, coalesce(sum(t.total) filter (where t.txn_date > ${addDays(p.to, -365)}),0) year_total
      from transactions t join parties p on p.id=t.party_id where ${S}
      group by p.id, p.name having max(t.txn_date) between ${addDays(p.to, -90)} and ${addDays(p.to, -30)}
      order by year_total desc limit 8`,
  ]);
  return { cur, prev, monthly, dow, customers, newRep, items, lapsed };
}

/* ---------- Profit ---------- */
export async function profitStats(p: Period) {
  const [lines, extra, ret, expenses, expByCat, byItem, missing, monthly, monthlyExp] = await Promise.all([
    sql<{ sales: number; covered: number; cogs: number }[]>`
      select coalesce(sum(l.amount),0) sales, coalesce(sum(l.amount) filter (where c.cost is not null),0) covered,
             coalesce(sum((l.qty + l.free_qty) * l.factor * c.cost),0) cogs
      from txn_lines l join transactions t on t.id=l.txn_id left join v_item_cost c on c.item_id=l.item_id
      where ${S} and t.txn_date between ${p.from} and ${p.to}`.then((r) => r[0]),
    sql<{ v: number }[]>`select coalesce(sum(extra_charge),0) v from transactions t where ${S} and txn_date between ${p.from} and ${p.to}`.then((r) => r[0].v),
    sql<{ v: number }[]>`select coalesce(sum(total),0) v from transactions where kind='sale_return' and status<>'cancelled' and txn_date between ${p.from} and ${p.to}`.then((r) => r[0].v),
    sql<{ v: number }[]>`select coalesce(sum(total),0) v from transactions where kind='expense' and status<>'cancelled' and txn_date between ${p.from} and ${p.to}`.then((r) => r[0].v),
    sql<{ name: string; total: number }[]>`
      select coalesce(c.name,'Other') name, sum(t.total) total from transactions t left join expense_categories c on c.id=t.category_id
      where t.kind='expense' and t.status<>'cancelled' and t.txn_date between ${p.from} and ${p.to} group by 1 order by 2 desc limit 8`,
    sql<{ id: number; name: string; unit: string; qty: number; sales: number; cost: number | null; cost_date: string | null }[]>`
      select i.id, i.name, i.unit, sum((l.qty + l.free_qty) * l.factor) qty, sum(l.amount) sales, c.cost, c.cost_date
      from txn_lines l join transactions t on t.id=l.txn_id join items i on i.id=l.item_id left join v_item_cost c on c.item_id=i.id
      where ${S} and t.txn_date between ${p.from} and ${p.to} group by i.id, i.name, i.unit, c.cost, c.cost_date order by sales desc limit 25`,
    sql<{ id: number; name: string; unit: string; sales: number; avg_rate: number }[]>`
      select i.id, i.name, i.unit, sum(l.amount) sales, round(sum(l.amount)/nullif(sum(l.qty * l.factor),0),2) avg_rate
      from txn_lines l join transactions t on t.id=l.txn_id join items i on i.id=l.item_id left join v_item_cost c on c.item_id=i.id
      where ${S} and t.txn_date between ${p.from} and ${p.to} and c.cost is null group by i.id, i.name, i.unit order by sales desc limit 10`,
    sql<{ m: string; sales: number; covered: number; cogs: number; extra: number }[]>`
      select to_char(date_trunc('month', t.txn_date), 'YYYY-MM') m, sum(l.amount) sales,
             coalesce(sum(l.amount) filter (where c.cost is not null),0) covered, coalesce(sum((l.qty + l.free_qty) * l.factor * c.cost),0) cogs, 0 extra
      from txn_lines l join transactions t on t.id=l.txn_id left join v_item_cost c on c.item_id=l.item_id
      where ${S} and t.txn_date >= (date_trunc('month', ${p.to}::date) - interval '5 months') and t.txn_date <= ${p.to} group by 1 order by 1`,
    sql<{ m: string; v: number }[]>`
      select to_char(date_trunc('month', txn_date), 'YYYY-MM') m, sum(total) v from transactions where kind='expense' and status<>'cancelled'
      and txn_date >= (date_trunc('month', ${p.to}::date) - interval '5 months') and txn_date <= ${p.to} group by 1`,
  ]);
  return { lines, extra, ret, expenses, expByCat, byItem, missing, monthly, monthlyExp };
}

/** Margin on the costed part of sales, scaled up to all sales. Null when too little of the sales has a known cost. */
export function estimateGross(sales: number, covered: number, cogs: number): { gross: number | null; coverage: number } {
  const coverage = sales > 0 ? covered / sales : 0;
  if (covered <= 0 || coverage < 0.5) return { gross: null, coverage };
  return { gross: (covered - cogs) * (sales / covered), coverage };
}

/* ---------- Cash ---------- */
export async function cashStats(p: Period) {
  const [byMode, opening, adj, inKinds, outKinds, daily, monthly] = await Promise.all([
    sql<{ mode: string; inn: number; out: number }[]>`
      select mode, coalesce(sum(amount) filter (where amount>0),0) inn, coalesce(-sum(amount) filter (where amount<0),0) out
      from v_money where txn_date between ${p.from} and ${p.to} group by mode`,
    sql<{ mode: string; v: number }[]>`select mode, sum(amount) v from v_money where txn_date < ${p.from} group by mode`,
    sql<{ before: number; during: number }[]>`
      select coalesce(sum(amount) filter (where adj_date < ${p.from}),0) before, coalesce(sum(amount) filter (where adj_date between ${p.from} and ${p.to}),0) during from cash_adjustments`.then((r) => r[0]),
    sql<{ kind: string; v: number }[]>`select kind, sum(amount) v from v_money where amount>0 and txn_date between ${p.from} and ${p.to} group by kind order by 2 desc`,
    sql<{ kind: string; v: number }[]>`select kind, -sum(amount) v from v_money where amount<0 and txn_date between ${p.from} and ${p.to} group by kind order by 2 desc`,
    sql<{ d: string; net: number }[]>`select txn_date d, sum(amount) net from v_money where txn_date between ${p.from} and ${p.to} group by 1 order by 1`,
    sql<{ m: string; inn: number; out: number }[]>`
      select to_char(date_trunc('month', txn_date), 'YYYY-MM') m, coalesce(sum(amount) filter (where amount>0),0) inn, coalesce(-sum(amount) filter (where amount<0),0) out
      from v_money where txn_date >= (date_trunc('month', ${p.to}::date) - interval '5 months') and txn_date <= ${p.to} group by 1 order by 1`,
  ]);
  return { byMode, opening, adj, inKinds, outKinds, daily, monthly };
}

/* ---------- Owed ---------- */
export async function owedStats(p: Period) {
  const today = todayIST();
  const [ageing, totals, top, payables, collected] = await Promise.all([
    sql<{ bucket: string; amt: number; parties: number }[]>`
      select case when ${today}::date - t.txn_date <= 30 then 'a' when ${today}::date - t.txn_date <= 60 then 'b' when ${today}::date - t.txn_date <= 90 then 'c' else 'd' end bucket,
             sum(d.due) amt, count(distinct t.party_id)::int parties
      from v_invoice_due d join transactions t on t.id=d.txn_id where d.due > 0.5 group by 1`,
    sql<{ receivable: number; payable: number; unpaid: number }[]>`
      select coalesce((select sum(balance) from v_party_balance where balance>0),0) receivable,
             coalesce((select -sum(balance) from v_party_balance where balance<0),0) payable,
             coalesce((select sum(due) from v_invoice_due),0) unpaid`.then((r) => r[0]),
    sql<{ id: number; name: string; balance: number; oldest: string | null }[]>`
      select p.id, p.name, b.balance,
        (select min(t.txn_date) from v_invoice_due d join transactions t on t.id=d.txn_id where d.party_id=p.id and d.due>0.5) oldest
      from parties p join v_party_balance b on b.party_id=p.id where b.balance>0.5 order by b.balance desc limit 15`,
    sql<{ id: number; name: string; balance: number }[]>`
      select p.id, p.name, -b.balance balance from parties p join v_party_balance b on b.party_id=p.id where b.balance<-0.5 order by b.balance limit 10`,
    sql<{ sales: number; received: number }[]>`
      select (select coalesce(sum(total),0) from transactions t where ${S} and txn_date between ${p.from} and ${p.to}) sales,
             (select coalesce(sum(amount),0) from v_money where kind in ('sale','payment_in') and txn_date between ${p.from} and ${p.to}) received`.then((r) => r[0]),
  ]);
  return { ageing, totals, top, payables, collected };
}

/* ---------- Stock ---------- */
export async function stockStats(p: Period) {
  const [value, movers, slow] = await Promise.all([
    sql<{ value: number; neg: number; nocost: number; items: number }[]>`
      select coalesce(sum(greatest(s.stock,0) * c.cost),0) value, count(*) filter (where s.stock<0)::int neg,
             count(*) filter (where c.cost is null and s.stock>0)::int nocost, count(*)::int items
      from items i join v_item_stock s on s.item_id=i.id join v_item_cost c on c.item_id=i.id where i.active and i.item_type='product'`.then((r) => r[0]),
    sql<{ id: number; name: string; unit: string; stock: number; sold30: number }[]>`
      select i.id, i.name, i.unit, s.stock, coalesce(v.sold30,0) sold30
      from items i join v_item_stock s on s.item_id=i.id
      left join (select l.item_id, sum((l.qty + l.free_qty) * l.factor) sold30 from txn_lines l join transactions t on t.id=l.txn_id
                 where ${S} and t.txn_date > ${addDays(p.to, -30)} and t.txn_date <= ${p.to} group by l.item_id) v on v.item_id=i.id
      where i.active and i.item_type='product' order by sold30 desc limit 15`,
    sql<{ id: number; name: string; unit: string; stock: number; last: string | null; worth: number | null }[]>`
      select i.id, i.name, i.unit, s.stock, (select max(t.txn_date) from txn_lines l join transactions t on t.id=l.txn_id where l.item_id=i.id and ${S}) last,
             s.stock * c.cost worth
      from items i join v_item_stock s on s.item_id=i.id join v_item_cost c on c.item_id=i.id
      where i.active and i.item_type='product' and s.stock > 0
        and not exists (select 1 from txn_lines l join transactions t on t.id=l.txn_id where l.item_id=i.id and ${S} and t.txn_date > ${addDays(p.to, -60)})
      order by worth desc nulls last limit 10`,
  ]);
  return { value, movers, slow };
}
