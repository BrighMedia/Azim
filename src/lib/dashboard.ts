import { sql } from "./db";
import { addDays, monthStart } from "./format";

export type Dash = Awaited<ReturnType<typeof loadDashboard>>;

export async function loadDashboard(date: string) {
  const ms = monthStart(date);
  const prevEnd = addDays(ms, -1);
  const prevStart = monthStart(prevEnd);

  const [today] = await sql<{ n: number; total: number }[]>`
    select count(*)::int n, coalesce(sum(total),0) total from transactions
    where kind='sale' and status<>'cancelled' and txn_date=${date}`;
  const [moneyToday] = await sql<{ cash: number; upi: number; cheque: number; total: number }[]>`
    select coalesce(sum(amount) filter (where mode='cash' and amount>0),0) cash,
           coalesce(sum(amount) filter (where mode='upi' and amount>0),0) upi,
           coalesce(sum(amount) filter (where mode='cheque' and amount>0),0) cheque,
           coalesce(sum(amount) filter (where amount>0),0) total
    from v_money where txn_date=${date}`;
  const [salesCash] = await sql<{ v: number }[]>`
    select coalesce(sum(paid),0) v from transactions where kind='sale' and status<>'cancelled' and txn_date=${date}`;
  const [payIn] = await sql<{ v: number }[]>`
    select coalesce(sum(paid),0) v from transactions where kind='payment_in' and status<>'cancelled' and txn_date=${date}`;

  const [owe] = await sql<{ collect: number; collect_n: number; pay: number; pay_n: number }[]>`
    select coalesce(sum(balance) filter (where balance>0),0) collect, count(*) filter (where balance>0)::int collect_n,
           coalesce(-sum(balance) filter (where balance<0),0) pay, count(*) filter (where balance<-0.5)::int pay_n
    from v_party_balance`;

  const bars = await sql<{ d: string; v: number }[]>`
    select txn_date d, sum(total) v from transactions
    where kind='sale' and status<>'cancelled' and txn_date<=${date}
    group by txn_date order by txn_date desc limit 12`;

  const [month] = await sql<{ n: number; total: number }[]>`
    select count(*)::int n, coalesce(sum(total),0) total from transactions
    where kind='sale' and status<>'cancelled' and txn_date between ${ms} and ${date}`;
  const [prev] = await sql<{ total: number }[]>`
    select coalesce(sum(total),0) total from transactions
    where kind='sale' and status<>'cancelled' and txn_date between ${prevStart} and ${prevEnd}`;
  const [monthMoney] = await sql<{ cash: number; upi: number; cheque: number }[]>`
    select coalesce(sum(amount) filter (where mode='cash'),0) cash, coalesce(sum(amount) filter (where mode='upi'),0) upi,
           coalesce(sum(amount) filter (where mode='cheque'),0) cheque
    from v_money where amount>0 and txn_date between ${ms} and ${date}`;

  const recent = await sql<{ id: number; number: string; party: string | null; items: string; total: number; paid: number; balance: number }[]>`
    select t.id, t.number, p.name party, t.total, t.paid, t.balance,
      (select string_agg(i.name || ' x ' || trim(trailing '.' from trim(trailing '0' from l.qty::text)), ', ' order by l.position)
       from txn_lines l join items i on i.id=l.item_id where l.txn_id=t.id) items
    from transactions t left join parties p on p.id=t.party_id
    where t.kind='sale' and t.status<>'cancelled' and t.txn_date<=${date}
    order by t.txn_date desc, t.id desc limit 6`;

  const debtors = await sql<{ id: number; name: string; balance: number }[]>`
    select p.id, p.name, b.balance from v_party_balance b join parties p on p.id=b.party_id
    where b.balance>0.5 order by b.balance desc limit 5`;
  const creditors = await sql<{ id: number; name: string; balance: number }[]>`
    select p.id, p.name, -b.balance balance from v_party_balance b join parties p on p.id=b.party_id
    where b.balance<-0.5 order by b.balance limit 3`;

  const topItems = await sql<{ name: string; qty: number; unit: string; amount: number }[]>`
    select i.name, sum(l.qty) qty, i.unit, sum(l.amount) amount
    from txn_lines l join transactions t on t.id=l.txn_id join items i on i.id=l.item_id
    where t.kind='sale' and t.status<>'cancelled' and t.txn_date between ${ms} and ${date}
    group by i.id, i.name, i.unit order by sum(l.amount) desc limit 4`;

  const [neg] = await sql<{ n: number }[]>`
    select count(*)::int n from v_item_stock s join items i on i.id=s.item_id
    where i.active and i.item_type='product' and s.stock<0`;
  const negWorst = await sql<{ name: string; stock: number; unit: string }[]>`
    select i.name, s.stock, i.unit from v_item_stock s join items i on i.id=s.item_id
    where i.active and i.item_type='product' and s.stock<0 order by s.stock limit 4`;

  const [last] = await sql<{ purchase: string | null; expense: string | null }[]>`
    select (select max(txn_date) from transactions where kind='purchase' and status<>'cancelled' and txn_date<=${date}) purchase,
           (select max(txn_date) from transactions where kind='expense' and status<>'cancelled' and txn_date<=${date}) expense`;
  const [ph] = await sql<{ total: number; with_phone: number }[]>`
    select count(*)::int total, count(*) filter (where coalesce(phone,'')<>'')::int with_phone from parties where active`;

  return { today, moneyToday, salesCash: salesCash.v, payIn: payIn.v, owe, bars: bars.reverse(), month, prev, monthMoney, recent, debtors, creditors, topItems, neg: neg.n, negWorst, last, ph };
}
