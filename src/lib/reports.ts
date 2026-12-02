import { sql } from "./db";

export type Col = { key: string; label: string; type?: "text" | "money" | "qty" | "date" | "int" };
export type Report = { id: string; label: string; dated: boolean; cols: Col[]; rows: Record<string, string | number | null>[]; note?: string };

export const REPORT_LIST = [
  ["daybook", "Day book"], ["sales_items", "Sales by item"], ["sales_party", "Sales by party"], ["purchases_items", "Purchases by item"],
  ["money", "Cash and UPI book"], ["expenses", "Expenses by category"], ["outstanding", "Outstanding by party"], ["stock", "Stock summary"], ["summary", "Period summary"],
] as const;

type Rows = Record<string, string | number | null>[];

export async function runReport(id: string, from: string, to: string): Promise<Report> {
  switch (id) {
    case "sales_items": {
      const rows = (await sql`
        select i.name item, i.unit, sum(l.qty * l.factor) qty, sum(l.amount) amount, round(sum(l.amount)/nullif(sum(l.qty * l.factor),0),2) avg_rate, count(distinct t.id) bills
        from txn_lines l join transactions t on t.id=l.txn_id join items i on i.id=l.item_id
        where t.kind='sale' and t.status<>'cancelled' and t.txn_date between ${from} and ${to}
        group by i.id, i.name, i.unit order by amount desc`) as unknown as Rows;
      return { id, label: "Sales by item", dated: true, rows, cols: [{ key: "item", label: "Item" }, { key: "unit", label: "Unit" }, { key: "qty", label: "Quantity", type: "qty" }, { key: "avg_rate", label: "Average rate", type: "money" }, { key: "bills", label: "Bills", type: "int" }, { key: "amount", label: "Amount", type: "money" }] };
    }
    case "purchases_items": {
      const rows = (await sql`
        select i.name item, i.unit, sum(l.qty * l.factor) qty, sum(l.amount) amount, round(sum(l.amount)/nullif(sum(l.qty * l.factor),0),2) avg_rate
        from txn_lines l join transactions t on t.id=l.txn_id join items i on i.id=l.item_id
        where t.kind='purchase' and t.status<>'cancelled' and t.txn_date between ${from} and ${to}
        group by i.id, i.name, i.unit order by amount desc`) as unknown as Rows;
      return { id, label: "Purchases by item", dated: true, rows, cols: [{ key: "item", label: "Item" }, { key: "unit", label: "Unit" }, { key: "qty", label: "Quantity", type: "qty" }, { key: "avg_rate", label: "Average rate", type: "money" }, { key: "amount", label: "Amount", type: "money" }] };
    }
    case "sales_party": {
      const rows = (await sql`
        select coalesce(p.name,'Cash sale') party, count(*) bills, sum(t.total) total, sum(t.paid) received, sum(t.balance) on_account
        from transactions t left join parties p on p.id=t.party_id
        where t.kind='sale' and t.status<>'cancelled' and t.txn_date between ${from} and ${to}
        group by p.id, p.name order by total desc`) as unknown as Rows;
      return { id, label: "Sales by party", dated: true, rows, cols: [{ key: "party", label: "Party" }, { key: "bills", label: "Bills", type: "int" }, { key: "total", label: "Sales", type: "money" }, { key: "received", label: "Received at billing", type: "money" }, { key: "on_account", label: "Put on account", type: "money" }] };
    }
    case "money": {
      const rows = (await sql`
        select txn_date d,
          sum(amount) filter (where mode='cash' and amount>0) cash_in, -sum(amount) filter (where mode='cash' and amount<0) cash_out,
          sum(amount) filter (where mode='upi' and amount>0) upi_in, -sum(amount) filter (where mode='upi' and amount<0) upi_out,
          sum(amount) filter (where mode='cheque') cheque_net
        from v_money where txn_date between ${from} and ${to} group by txn_date order by txn_date desc`) as unknown as Rows;
      return { id, label: "Cash and UPI book", dated: true, rows, cols: [{ key: "d", label: "Date", type: "date" }, { key: "cash_in", label: "Cash in", type: "money" }, { key: "cash_out", label: "Cash out", type: "money" }, { key: "upi_in", label: "UPI in", type: "money" }, { key: "upi_out", label: "UPI out", type: "money" }, { key: "cheque_net", label: "Cheque net", type: "money" }] };
    }
    case "expenses": {
      const rows = (await sql`
        select coalesce(c.name,'Uncategorised') category, count(*) entries, sum(t.total) total
        from transactions t left join expense_categories c on c.id=t.category_id
        where t.kind='expense' and t.status<>'cancelled' and t.txn_date between ${from} and ${to}
        group by c.id, c.name order by total desc`) as unknown as Rows;
      return { id, label: "Expenses by category", dated: true, rows, cols: [{ key: "category", label: "Category" }, { key: "entries", label: "Entries", type: "int" }, { key: "total", label: "Amount", type: "money" }] };
    }
    case "outstanding": {
      const rows = (await sql`
        select p.name party, nullif(p.phone,'') phone, b.balance,
          (select max(txn_date) from transactions t where t.party_id=p.id and t.kind='payment_in' and t.status<>'cancelled') last_payment
        from parties p join v_party_balance b on b.party_id=p.id where abs(b.balance)>0.5 order by b.balance desc`) as unknown as Rows;
      return { id, label: "Outstanding by party", dated: false, rows, note: "Positive means the party owes you. Negative means you owe the party.", cols: [{ key: "party", label: "Party" }, { key: "phone", label: "Phone" }, { key: "last_payment", label: "Last payment", type: "date" }, { key: "balance", label: "Balance", type: "money" }] };
    }
    case "stock": {
      const rows = (await sql`
        select i.name item, i.unit, s.stock, i.purchase_price, round(greatest(s.stock,0)*i.purchase_price,2) value
        from items i join v_item_stock s on s.item_id=i.id where i.active and i.item_type='product' order by value desc, i.name`) as unknown as Rows;
      return { id, label: "Stock summary", dated: false, rows, note: "Items below zero are counted as zero value. Fix them from Items and stock, then Count stock.", cols: [{ key: "item", label: "Item" }, { key: "unit", label: "Unit" }, { key: "stock", label: "Stock", type: "qty" }, { key: "purchase_price", label: "Purchase rate", type: "money" }, { key: "value", label: "Value", type: "money" }] };
    }
    case "summary": {
      const [s] = await sql<{ sales: number; bills: number; purchases: number; expenses: number; received: number; paid_out: number }[]>`
        select coalesce(sum(total) filter (where kind='sale'),0) sales, count(*) filter (where kind='sale')::int bills,
          coalesce(sum(total) filter (where kind='purchase'),0) purchases, coalesce(sum(total) filter (where kind='expense'),0) expenses,
          coalesce(sum(paid) filter (where kind='payment_in'),0) received, coalesce(sum(paid) filter (where kind='payment_out'),0) paid_out
        from transactions where status<>'cancelled' and txn_date between ${from} and ${to}`;
      const rows: Rows = [
        { line: "Sales", amount: s.sales, note: `${s.bills} bills` }, { line: "Purchases recorded", amount: s.purchases, note: "" },
        { line: "Expenses recorded", amount: s.expenses, note: "" }, { line: "Payments received", amount: s.received, note: "" }, { line: "Payments made", amount: s.paid_out, note: "" },
        { line: "Sales less purchases and expenses", amount: s.sales - s.purchases - s.expenses, note: "Only as good as what has been recorded" },
      ];
      return { id, label: "Period summary", dated: true, rows, note: s.purchases === 0 ? "No purchases are recorded in this period, so the last line overstates your margin." : undefined, cols: [{ key: "line", label: "" }, { key: "note", label: "" }, { key: "amount", label: "Amount", type: "money" }] };
    }
    default: {
      const rows = (await sql`
        select t.txn_date d, t.kind::text kind, t.number, coalesce(p.name, c.name, '') who, t.total,
          (select string_agg(mode, '+') from txn_payments where txn_id=t.id) mode
        from transactions t left join parties p on p.id=t.party_id left join expense_categories c on c.id=t.category_id
        where t.status<>'cancelled' and t.kind not in ('opening_balance','estimate','purchase_order') and t.txn_date between ${from} and ${to}
        order by t.txn_date desc, t.id desc limit 3000`) as unknown as Rows;
      return { id: "daybook", label: "Day book", dated: true, rows, cols: [{ key: "d", label: "Date", type: "date" }, { key: "kind", label: "Entry" }, { key: "number", label: "No." }, { key: "who", label: "Party or category" }, { key: "mode", label: "Mode" }, { key: "total", label: "Amount", type: "money" }] };
    }
  }
}
