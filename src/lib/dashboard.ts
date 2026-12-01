import { sql } from "./db";
import { addDays, monthStart } from "./format";

export type Dash = Awaited<ReturnType<typeof loadDashboard>>;

type Recent = { id: number; number: string; party: string | null; total: number; paid: number; balance: number; due: number; txn_date: string };
type Raw = {
  today: { n: number; total: number; paid: number };
  money: { cash: number; upi: number; total: number; payin: number };
  owe: { collect: number; collect_n: number; pay: number; pay_n: number };
  bars: { d: string; v: number }[];
  month: { n: number; total: number; cash: number; upi: number };
  prev: { total: number };
  recent: Recent[];
  debtors: { id: number; name: string; phone: string | null; balance: number }[];
  neg: { n: number; worst: string | null; worst_qty: number | null; worst_unit: string | null };
  last: { purchase: string | null; expense: string | null };
  ph: { total: number; with_phone: number };
  hidden: { key: string; hidden_until: string }[];
};

/**
 * Everything the home page shows, in ONE database round trip. Each trip to the database costs about
 * a fifth of a second when the server and the database are on different continents, so one trip
 * beats eighteen however fast each query is.
 */
export async function loadDashboard(date: string, userId: string) {
  const ms = monthStart(date);
  const prevEnd = addDays(ms, -1);
  const prevStart = monthStart(prevEnd);

  const [row] = await sql<{ r: Raw }[]>`
    with pb as materialized (select party_id, balance from v_party_balance),
    sales as materialized (select id, txn_date, total, paid from transactions where kind='sale' and status<>'cancelled' and txn_date <= ${date}::date)
    select json_build_object(
      'today', (select json_build_object('n', count(*), 'total', coalesce(sum(total),0), 'paid', coalesce(sum(paid),0)) from sales where txn_date=${date}::date),
      'money', (select json_build_object(
                  'cash', coalesce(sum(amount) filter (where mode='cash' and amount>0),0),
                  'upi', coalesce(sum(amount) filter (where mode='upi' and amount>0),0),
                  'total', coalesce(sum(amount) filter (where amount>0),0),
                  'payin', coalesce(sum(amount) filter (where kind='payment_in'),0))
                from v_money where txn_date=${date}::date),
      'owe', (select json_build_object(
                'collect', coalesce(sum(balance) filter (where balance>0),0), 'collect_n', count(*) filter (where balance>0),
                'pay', coalesce(-sum(balance) filter (where balance<0),0), 'pay_n', count(*) filter (where balance<-0.5)) from pb),
      'bars', coalesce((select json_agg(json_build_object('d', d, 'v', v) order by d) from
                (select txn_date d, sum(total) v from sales group by txn_date order by txn_date desc limit 12) x), '[]'::json),
      'month', json_build_object(
                'n', (select count(*) from sales where txn_date >= ${ms}::date),
                'total', (select coalesce(sum(total),0) from sales where txn_date >= ${ms}::date),
                'cash', (select coalesce(sum(amount),0) from v_money where mode='cash' and amount>0 and txn_date between ${ms}::date and ${date}::date),
                'upi', (select coalesce(sum(amount),0) from v_money where mode='upi' and amount>0 and txn_date between ${ms}::date and ${date}::date)),
      'prev', (select json_build_object('total', coalesce(sum(total),0)) from transactions where kind='sale' and status<>'cancelled' and txn_date between ${prevStart}::date and ${prevEnd}::date),
      'recent', coalesce((select json_agg(x order by x.txn_date desc, x.id desc) from (
                  select t.id, t.number, t.txn_date, p.name party, t.total, t.paid, t.balance,
                         coalesce((select d.due from v_invoice_due d where d.party_id=t.party_id and d.txn_id=t.id), 0) due
                  from transactions t left join parties p on p.id=t.party_id
                  where t.kind='sale' and t.status<>'cancelled' and t.txn_date <= ${date}::date
                  order by t.txn_date desc, t.id desc limit 6) x), '[]'::json),
      'debtors', coalesce((select json_agg(x order by x.balance desc) from (
                  select p.id, p.name, nullif(p.phone,'') phone, b.balance from pb b join parties p on p.id=b.party_id
                  where b.balance > 0.5 order by b.balance desc limit 5) x), '[]'::json),
      'neg', (with neg as (select i.name, s.stock, i.unit from v_item_stock s join items i on i.id=s.item_id where i.active and i.item_type='product' and s.stock<0)
              select json_build_object('n', (select count(*) from neg),
                'worst', (select name from neg order by stock limit 1), 'worst_qty', (select stock from neg order by stock limit 1), 'worst_unit', (select unit from neg order by stock limit 1))),
      'last', json_build_object(
                'purchase', (select max(txn_date) from transactions where kind='purchase' and status<>'cancelled' and txn_date <= ${date}::date),
                'expense', (select max(txn_date) from transactions where kind='expense' and status<>'cancelled' and txn_date <= ${date}::date)),
      'ph', (select json_build_object('total', count(*), 'with_phone', count(*) filter (where coalesce(phone,'')<>'')) from parties where active),
      'hidden', coalesce((select json_agg(json_build_object('key', key, 'hidden_until', hidden_until)) from alert_prefs where user_id=${userId}), '[]'::json)
    ) r`;
  const r = row.r;
  return { ...r, bars: r.bars };
}
