import { sql } from "./db";
import { addDays, monthStart } from "./format";

export type Dash = Awaited<ReturnType<typeof loadDashboard>>;

type Raw = {
  today: { n: number; total: number };
  money: { cash: number; upi: number; total: number };
  owe: { collect: number; collect_n: number; pay: number; pay_n: number; nophone_n: number };
  month: { n: number; total: number; cash: number; upi: number };
  prev: { n: number; total: number; collected: number; total_td: number; collected_td: number };
  stock: { value: number; in_stock: number; below_zero: number; with_cost: number };
  costs: { sold: number; with_cost: number };
  months: { m: string; v: number; n: number }[];
  days: { d: string; v: number; n: number }[];
  activity: { id: number; kind: string; number: string | null; party: string | null; party_id: number | null; amount: number; txn_date: string; mode: string | null }[];
  top: { id: number | null; name: string; v: number; n: number }[];
  last_purchase: string | null;
  hidden: { key: string; hidden_until: string }[];
};

/**
 * Everything the dashboard shows, in ONE database round trip (each trip costs a fifth of a second or more when the
 * server and the database are far apart, so one trip beats twenty however fast each query is).
 */
export async function loadDashboard(date: string, userId: string) {
  const ms = monthStart(date);
  const prevEnd = addDays(ms, -1);
  const prevStart = monthStart(prevEnd);
  // Same day of last month, so early in the month we compare 1–2 Dec with 1–2 Nov, not with all of November.
  const prevSame = prevStart.slice(0, 8) + date.slice(8, 10);
  const six = new Date(ms + "T00:00:00Z");
  six.setUTCMonth(six.getUTCMonth() - 5);
  const sixStart = six.toISOString().slice(0, 10);

  const [row] = await sql<{ r: Raw }[]>`
    with pb as materialized (select party_id, balance from v_party_balance),
    st as materialized (select i.id, i.purchase_price, s.stock from items i join v_item_stock s on s.item_id=i.id where i.active and i.item_type='product'),
    sales as materialized (select id, party_id, txn_date, total from transactions where kind='sale' and status<>'cancelled' and txn_date between ${sixStart}::date and ${date}::date)
    select json_build_object(
      'today', (select json_build_object('n', count(*), 'total', coalesce(sum(total),0)) from sales where txn_date=${date}::date),
      'money', (select json_build_object(
                  'cash', coalesce(sum(amount) filter (where mode='cash' and amount>0),0),
                  'upi', coalesce(sum(amount) filter (where mode='upi' and amount>0),0),
                  'total', coalesce(sum(amount) filter (where amount>0),0))
                from v_money where txn_date=${date}::date),
      'owe', (select json_build_object(
                'collect', coalesce(sum(b.balance) filter (where b.balance>0.5),0), 'collect_n', count(*) filter (where b.balance>0.5),
                'pay', coalesce(-sum(b.balance) filter (where b.balance<-0.5),0), 'pay_n', count(*) filter (where b.balance<-0.5),
                'nophone_n', count(*) filter (where b.balance>0.5 and coalesce(p.phone,'')=''))
              from pb b join parties p on p.id=b.party_id),
      'month', json_build_object(
                'n', (select count(*) from sales where txn_date >= ${ms}::date),
                'total', (select coalesce(sum(total),0) from sales where txn_date >= ${ms}::date),
                'cash', (select coalesce(sum(amount),0) from v_money where mode='cash' and amount>0 and txn_date between ${ms}::date and ${date}::date),
                'upi', (select coalesce(sum(amount),0) from v_money where mode='upi' and amount>0 and txn_date between ${ms}::date and ${date}::date)),
      'prev', json_build_object(
                'n', (select count(*) from sales where txn_date between ${prevStart}::date and ${prevEnd}::date),
                'total', (select coalesce(sum(total),0) from sales where txn_date between ${prevStart}::date and ${prevEnd}::date),
                'collected', (select coalesce(sum(amount),0) from v_money where amount>0 and txn_date between ${prevStart}::date and ${prevEnd}::date),
                'total_td', (select coalesce(sum(total),0) from sales where txn_date between ${prevStart}::date and least(${prevSame}::date, ${prevEnd}::date)),
                'collected_td', (select coalesce(sum(amount),0) from v_money where amount>0 and txn_date between ${prevStart}::date and least(${prevSame}::date, ${prevEnd}::date))),
      'stock', (select json_build_object(
                'value', coalesce(sum(stock*purchase_price) filter (where stock>0),0), 'in_stock', count(*) filter (where stock>0.0005),
                'below_zero', count(*) filter (where stock<-0.0005), 'with_cost', count(*) filter (where stock>0.0005 and purchase_price>0)) from st),
      'costs', (select json_build_object('sold', count(distinct l.item_id), 'with_cost', count(distinct l.item_id) filter (where i.purchase_price>0))
                from txn_lines l join sales t on t.id=l.txn_id join items i on i.id=l.item_id where t.txn_date >= ${ms}::date),
      'months', coalesce((select json_agg(x order by x.m) from (
                select to_char(date_trunc('month', txn_date), 'YYYY-MM') m, sum(total) v, count(*) n from sales group by 1) x), '[]'::json),
      'days', coalesce((select json_agg(x order by x.d) from (
                select txn_date d, sum(total) v, count(*) n from sales group by txn_date order by txn_date desc limit 14) x), '[]'::json),
      'activity', coalesce((select json_agg(x order by x.created_at desc, x.id desc) from (
                select t.id, t.kind::text kind, t.number, p.name party, t.party_id, (case when t.kind in ('payment_in','payment_out') then t.paid + t.discount else t.total end) amount,
                  t.txn_date, t.created_at, (select string_agg(mode, '+') from txn_payments where txn_id=t.id) mode
                from transactions t left join parties p on p.id=t.party_id
                where t.status<>'cancelled' and t.kind in ('sale','payment_in','payment_out','purchase','expense') and t.txn_date <= ${date}::date
                order by t.created_at desc, t.id desc limit 7) x), '[]'::json),
      'top', coalesce((select json_agg(x order by x.v desc) from (
                select p.id, coalesce(p.name, 'Cash sale') name, sum(s.total) v, count(*) n from sales s left join parties p on p.id=s.party_id
                where s.txn_date >= ${ms}::date group by p.id, p.name order by 3 desc limit 5) x), '[]'::json),
      'last_purchase', (select max(txn_date) from transactions where kind='purchase' and status<>'cancelled' and txn_date <= ${date}::date),
      'hidden', coalesce((select json_agg(json_build_object('key', key, 'hidden_until', hidden_until)) from alert_prefs where user_id=${userId}), '[]'::json)
    ) r`;
  return row.r;
}
