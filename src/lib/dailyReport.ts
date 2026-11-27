import { sql } from "./db";
import { dmy, inr, num, weekday } from "./format";

export type DailyReport = Awaited<ReturnType<typeof buildDailyReport>>;

export async function buildDailyReport(date: string) {
  const [shopRow] = await sql<{ value: { name: string } }[]>`select value from app_settings where key='shop'`;
  const shop = shopRow?.value.name ?? "S.S Tradings";
  const [sales] = await sql<{ n: number; total: number }[]>`
    select count(*)::int n, coalesce(sum(total),0) total from transactions where kind='sale' and status<>'cancelled' and txn_date=${date}`;
  const [money] = await sql<{ cash: number; upi: number; cheque: number; total: number }[]>`
    select coalesce(sum(amount) filter (where mode='cash' and amount>0),0) cash, coalesce(sum(amount) filter (where mode='upi' and amount>0),0) upi,
      coalesce(sum(amount) filter (where mode='cheque' and amount>0),0) cheque, coalesce(sum(amount) filter (where amount>0),0) total
    from v_money where txn_date=${date}`;
  const [pur] = await sql<{ n: number; total: number }[]>`
    select count(*)::int n, coalesce(sum(total),0) total from transactions where kind='purchase' and status<>'cancelled' and txn_date=${date}`;
  const [exp] = await sql<{ n: number; total: number }[]>`
    select count(*)::int n, coalesce(sum(total),0) total from transactions where kind='expense' and status<>'cancelled' and txn_date=${date}`;
  const [owe] = await sql<{ collect: number; pay: number }[]>`
    select coalesce(sum(balance) filter (where balance>0),0) collect, coalesce(-sum(balance) filter (where balance<0),0) pay from v_party_balance`;
  const top = await sql<{ name: string; qty: number; unit: string; amount: number }[]>`
    select i.name, sum(l.qty) qty, i.unit, sum(l.amount) amount from txn_lines l join transactions t on t.id=l.txn_id join items i on i.id=l.item_id
    where t.kind='sale' and t.status<>'cancelled' and t.txn_date=${date} group by i.id, i.name, i.unit order by amount desc limit 3`;
  const [neg] = await sql<{ n: number }[]>`
    select count(*)::int n from v_item_stock s join items i on i.id=s.item_id where i.active and i.item_type='product' and s.stock<0`;
  const worst = await sql<{ name: string; stock: number; unit: string }[]>`
    select i.name, s.stock, i.unit from v_item_stock s join items i on i.id=s.item_id where i.active and i.item_type='product' and s.stock<0 order by s.stock limit 3`;
  const [last] = await sql<{ purchase: string | null }[]>`select max(txn_date) purchase from transactions where kind='purchase' and status<>'cancelled' and txn_date<=${date}`;

  const attention: string[] = [];
  if (!last.purchase) attention.push("No purchase has been entered yet.");
  else if ((Date.parse(date) - Date.parse(last.purchase)) / 86400000 > 7) attention.push(`No purchase entered since ${dmy(last.purchase)}.`);
  if (neg.n > 0) attention.push(`${neg.n} items are below zero stock.`);

  const lines = [
    `*${shop}: Daily report*`,
    `${weekday(date)}, ${dmy(date)}`,
    "",
    `*Sales:* ${inr(sales.total)} (${sales.n} bills)`,
    `*Money in:* ${inr(money.total)} (cash ${inr(money.cash)}, UPI ${inr(money.upi)}${money.cheque ? `, cheque ${inr(money.cheque)}` : ""})`,
    `*Purchases:* ${pur.n ? `${inr(pur.total)} (${pur.n} bills)` : "None recorded"}`,
    `*Expenses:* ${exp.n ? inr(exp.total) : "None recorded"}`,
    `*To collect:* ${inr(owe.collect)}`,
    `*To pay:* ${inr(owe.pay)}`,
  ];
  if (top.length) lines.push("", "*Sold today*", ...top.map((t) => `- ${t.name}: ${num(t.qty)} ${t.unit}, ${inr(t.amount)}`));
  if (worst.length) lines.push("", `*Stock below zero:* ${neg.n} items`, ...worst.map((w) => `- ${w.name}: ${num(w.stock)} ${w.unit}`));
  if (attention.length) lines.push("", "*Needs attention*", ...attention.map((a) => `- ${a}`));

  return { date, text: lines.join("\n"), data: { sales, money, purchases: pur, expenses: exp, owe, top, negative: neg.n, worst, attention } };
}
