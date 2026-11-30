import { sql } from "./db";
import { addDays, monthStart } from "./format";

export type Dash = Awaited<ReturnType<typeof loadDashboard>>;

/** Everything the dashboard shows, fetched side by side so the page costs one round trip, not eighteen. */
export async function loadDashboard(date: string, userId: string) {
  const ms = monthStart(date);
  const prevEnd = addDays(ms, -1);
  const prevStart = monthStart(prevEnd);

  const [today, money, owe, bars, month, prev, recent, debtors, negCount, last, phones, hidden] = await Promise.all([
    sql<{ n: number; total: number; paid: number }[]>`
      select count(*)::int n, coalesce(sum(total),0) total, coalesce(sum(paid),0) paid from transactions
      where kind='sale' and status<>'cancelled' and txn_date=${date}`.then((r) => r[0]),
    sql<{ cash: number; upi: number; total: number; payin: number }[]>`
      select coalesce(sum(amount) filter (where mode='cash' and amount>0),0) cash,
             coalesce(sum(amount) filter (where mode='upi' and amount>0),0) upi,
             coalesce(sum(amount) filter (where amount>0),0) total,
             coalesce(sum(amount) filter (where kind='payment_in'),0) payin
      from v_money where txn_date=${date}`.then((r) => r[0]),
    sql<{ collect: number; collect_n: number; pay: number; pay_n: number }[]>`
      select coalesce(sum(balance) filter (where balance>0),0) collect, count(*) filter (where balance>0)::int collect_n,
             coalesce(-sum(balance) filter (where balance<0),0) pay, count(*) filter (where balance<-0.5)::int pay_n
      from v_party_balance`.then((r) => r[0]),
    sql<{ d: string; v: number }[]>`
      select txn_date d, sum(total) v from transactions
      where kind='sale' and status<>'cancelled' and txn_date<=${date}
      group by txn_date order by txn_date desc limit 12`,
    sql<{ n: number; total: number; cash: number; upi: number }[]>`
      select (select count(*)::int from transactions where kind='sale' and status<>'cancelled' and txn_date between ${ms} and ${date}) n,
             (select coalesce(sum(total),0) from transactions where kind='sale' and status<>'cancelled' and txn_date between ${ms} and ${date}) total,
             (select coalesce(sum(amount),0) from v_money where mode='cash' and amount>0 and txn_date between ${ms} and ${date}) cash,
             (select coalesce(sum(amount),0) from v_money where mode='upi' and amount>0 and txn_date between ${ms} and ${date}) upi`.then((r) => r[0]),
    sql<{ total: number }[]>`
      select coalesce(sum(total),0) total from transactions
      where kind='sale' and status<>'cancelled' and txn_date between ${prevStart} and ${prevEnd}`.then((r) => r[0]),
    sql<{ id: number; number: string; party: string | null; total: number; paid: number; balance: number; due: number }[]>`
      select t.id, t.number, p.name party, t.total, t.paid, t.balance, coalesce(d.due,0) due
      from transactions t left join parties p on p.id=t.party_id left join v_invoice_due d on d.txn_id=t.id
      where t.kind='sale' and t.status<>'cancelled' and t.txn_date<=${date}
      order by t.txn_date desc, t.id desc limit 6`,
    sql<{ id: number; name: string; balance: number }[]>`
      select p.id, p.name, b.balance from v_party_balance b join parties p on p.id=b.party_id
      where b.balance>0.5 order by b.balance desc limit 5`,
    sql<{ n: number; worst: string | null; worst_qty: number | null; worst_unit: string | null }[]>`
      with neg as (select i.name, s.stock, i.unit from v_item_stock s join items i on i.id=s.item_id
                   where i.active and i.item_type='product' and s.stock<0)
      select (select count(*)::int from neg) n,
             (select name from neg order by stock limit 1) worst, (select stock from neg order by stock limit 1) worst_qty,
             (select unit from neg order by stock limit 1) worst_unit`.then((r) => r[0]),
    sql<{ purchase: string | null; expense: string | null }[]>`
      select (select max(txn_date) from transactions where kind='purchase' and status<>'cancelled' and txn_date<=${date}) purchase,
             (select max(txn_date) from transactions where kind='expense' and status<>'cancelled' and txn_date<=${date}) expense`.then((r) => r[0]),
    sql<{ total: number; with_phone: number }[]>`
      select count(*)::int total, count(*) filter (where coalesce(phone,'')<>'')::int with_phone from parties where active`.then((r) => r[0]),
    sql<{ key: string; hidden_until: string }[]>`select key, hidden_until from alert_prefs where user_id=${userId}`,
  ]);

  return { today, money, owe, bars: bars.reverse(), month, prev, recent, debtors, neg: negCount, last, ph: phones, hidden };
}
