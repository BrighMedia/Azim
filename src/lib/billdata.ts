import { sql } from "./db";
import type { ItemOpt, PartyOpt } from "@/components/BillForm";
import type { BillKind, ReceiptData, ShopInfo } from "./billing";
import { BILL_TITLES } from "./billing";
import { getShop } from "./shop";
import { todayIST } from "./format";

export async function loadShop(): Promise<ShopInfo> {
  return getShop();
}

/** Everything the billing form needs in one go: items with live stock, parties with live balance, and remembered rates. */
export async function loadBillFormData(kind: "sale" | "purchase" | "purchase_order") {
  const col = kind === "sale" ? sql`sale_rate` : sql`purchase_rate`;
  const lastKind = kind === "sale" ? "sale" : "purchase";
  const ist = todayIST();
  const period = ist.slice(2, 4) + ist.slice(5, 7);
  // One round trip, not six: everything the form needs is fetched side by side.
  const [items, parties, explicit, last, counter, shop] = await Promise.all([
    sql<ItemOpt[]>`
      select i.id, i.name, i.unit, i.sale_price "salePrice", i.purchase_price "purchasePrice", s.stock,
        nullif(i.alt_unit,'') "altUnit", i.alt_factor "altFactor"
      from items i join v_item_stock s on s.item_id=i.id
      where i.active and i.item_type='product' order by i.name`,
    sql<PartyOpt[]>`
      select p.id, p.name, b.balance, nullif(p.phone,'') phone, p.credit_limit "creditLimit"
      from parties p join v_party_balance b on b.party_id=p.id where p.active order by p.name`,
    sql<{ p: number; i: number; r: number }[]>`
      select r.party_id p, r.item_id i, r.${col} r from party_item_rates r join items i on i.id=r.item_id
      where r.${col} > 0 and (i.price_updated_at is null or r.updated_at > i.price_updated_at)`,
    sql<{ p: number; i: number; r: number }[]>`
      select distinct on (t.party_id, l.item_id) t.party_id p, l.item_id i, round(l.rate / nullif(l.factor, 0), 2) r
      from txn_lines l join transactions t on t.id=l.txn_id join items it on it.id=l.item_id
      where t.kind=${lastKind}::txn_kind and t.status<>'cancelled' and t.party_id is not null and l.rate>0
        and (it.price_updated_at is null or t.created_at > it.price_updated_at)
      order by t.party_id, l.item_id, t.txn_date desc, t.id desc`,
    kind === "sale"
      ? sql<{ n: string }[]>`
          select ${period} || '-' || lpad(coalesce((select next_no from doc_sequences where kind='sale' and period=${period}), 1)::text, 4, '0') n`
      : sql<{ n: string }[]>`select coalesce(prefix,'') || next_no::text n from doc_counters where kind=${kind}::txn_kind`,
    getShop(),
  ]);
  // Purchase prices are owner-only: never send them to the browser on a sale screen.
  if (kind === "sale") for (const i of items) i.purchasePrice = 0;
  const rates: Record<string, number> = {};
  for (const r of last) rates[`${r.p}:${r.i}`] = r.r;
  for (const r of explicit) rates[`${r.p}:${r.i}`] = r.r; // explicit party rate wins
  return { items, parties, rates, nextNumber: counter[0]?.n ?? "1", shop };
}

export type TxnRow = {
  id: number; kind: BillKind; number: string | null; txn_date: string; party_id: number | null; party: string | null; phone: string | null;
  total: number; paid: number; balance: number; extra_charge: number; extra_name: string | null; round_off: number; note: string | null;
  status: string; created_by: string | null; mode: string | null; due: number;
};

export async function loadTxn(id: number): Promise<TxnRow | null> {
  const [t] = await sql<TxnRow[]>`
    select t.id, t.kind::text kind, t.number, t.txn_date, t.party_id, p.name party, nullif(p.phone,'') phone, t.total, t.paid, t.balance,
      t.extra_charge, t.extra_name, t.round_off, t.note, t.status, t.created_by,
      (select string_agg(mode, '+') from txn_payments where txn_id=t.id) mode, coalesce(d.due,0) due
    from transactions t left join parties p on p.id=t.party_id left join v_invoice_due d on d.txn_id=t.id where t.id=${id}`;
  return (t as TxnRow) ?? null;
}

export async function loadReceipt(t: TxnRow): Promise<ReceiptData> {
  const [lines, bal, eff, shop] = await Promise.all([
    sql<{ name: string; qty: number; unit: string; rate: number; amount: number }[]>`
      select i.name, l.qty, coalesce(l.unit, i.unit) unit, l.rate, l.amount
      from txn_lines l join items i on i.id=l.item_id where l.txn_id=${t.id} order by l.position, l.id`,
    t.party_id ? sql<{ balance: number }[]>`select balance from v_party_balance where party_id=${t.party_id}` : Promise.resolve([]),
    t.party_id ? sql<{ effect: number }[]>`select coalesce(effect,0) effect from v_ledger where txn_id=${t.id}` : Promise.resolve([]),
    getShop(),
  ]);
  const prev = t.party_id ? Math.round(((bal[0]?.balance ?? 0) - (eff[0]?.effect ?? 0)) * 100) / 100 : null;
  const extra = Number(t.extra_charge);
  return {
    shop, title: BILL_TITLES[t.kind] ?? t.kind, number: t.number ?? String(t.id), date: t.txn_date,
    partyName: t.party ?? "Cash sale", lines,
    subtotal: Math.round((t.total - extra - t.round_off) * 100) / 100, extraCharge: extra, extraName: t.extra_name ?? "", roundOff: t.round_off,
    total: t.total, paid: t.paid, mode: (t.mode ?? "").toUpperCase(), balance: t.balance, prevBalance: prev,
  };
}

type BillRow = Omit<TxnRow, "mode" | "due"> & { mode: string | null; due: number; lines: { name: string; qty: number; unit: string; rate: number; amount: number }[]; party_balance: number | null; effect: number | null };

/** One bill, its lines, its payment mode and the party's balance in a single database round trip. */
export async function loadBill(id: number): Promise<{ t: TxnRow; r: ReceiptData } | null> {
  const [[b], shop] = await Promise.all([
    sql<BillRow[]>`
      select t.id, t.kind::text kind, t.number, t.txn_date, t.party_id, p.name party, nullif(p.phone,'') phone, t.total, t.paid, t.balance,
        t.extra_charge, t.extra_name, t.round_off, t.note, t.status, t.created_by,
        (select string_agg(mode, '+') from txn_payments where txn_id=t.id) mode,
        coalesce((select d.due from v_invoice_due d where d.party_id=t.party_id and d.txn_id=t.id), 0) due,
        coalesce((select json_agg(json_build_object('name', i.name, 'qty', l.qty, 'unit', coalesce(l.unit, i.unit), 'rate', l.rate, 'amount', l.amount) order by l.position, l.id)
                  from txn_lines l join items i on i.id=l.item_id where l.txn_id=t.id), '[]'::json) lines,
        (select balance from v_party_balance where party_id=t.party_id) party_balance,
        (select effect from v_ledger where txn_id=t.id) effect
      from transactions t left join parties p on p.id=t.party_id where t.id=${id}`,
    getShop(),
  ]);
  if (!b) return null;
  const { lines, party_balance, effect, ...rest } = b;
  const t = rest as TxnRow;
  const prev = t.party_id ? Math.round(((party_balance ?? 0) - (effect ?? 0)) * 100) / 100 : null;
  const extra = Number(t.extra_charge);
  const r: ReceiptData = {
    shop, title: BILL_TITLES[t.kind] ?? t.kind, number: t.number ?? String(t.id), date: t.txn_date,
    partyName: t.party ?? "Cash sale", lines,
    subtotal: Math.round((t.total - extra - t.round_off) * 100) / 100, extraCharge: extra, extraName: t.extra_name ?? "", roundOff: t.round_off,
    total: t.total, paid: t.paid, mode: (t.mode ?? "").toUpperCase(), balance: t.balance, prevBalance: prev,
  };
  return { t, r };
}
