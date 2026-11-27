import { sql } from "./db";
import type { ItemOpt, PartyOpt } from "@/components/BillForm";
import type { BillKind, ReceiptData, ShopInfo } from "./billing";
import { BILL_TITLES } from "./billing";

export async function loadShop(): Promise<ShopInfo> {
  const [row] = await sql<{ value: ShopInfo }[]>`select value from app_settings where key='shop'`;
  return row?.value ?? { name: "S.S Tradings" };
}

/** Everything the billing form needs in one go: items with live stock, parties with live balance, and remembered rates. */
export async function loadBillFormData(kind: "sale" | "purchase" | "purchase_order") {
  const items = await sql<ItemOpt[]>`
    select i.id, i.name, i.unit, i.sale_price "salePrice", i.purchase_price "purchasePrice", s.stock
    from items i join v_item_stock s on s.item_id=i.id
    where i.active and i.item_type='product' order by i.name`;
  // Purchase prices are owner-only: never send them to the browser on a sale screen.
  if (kind === "sale") for (const i of items) i.purchasePrice = 0;
  const parties = await sql<PartyOpt[]>`
    select p.id, p.name, b.balance, nullif(p.phone,'') phone
    from parties p join v_party_balance b on b.party_id=p.id where p.active order by p.name`;
  const col = kind === "sale" ? sql`sale_rate` : sql`purchase_rate`;
  const explicit = await sql<{ p: number; i: number; r: number }[]>`
    select party_id p, item_id i, ${col} r from party_item_rates where ${col} > 0`;
  const lastKind = kind === "sale" ? "sale" : "purchase";
  const last = await sql<{ p: number; i: number; r: number }[]>`
    select distinct on (t.party_id, l.item_id) t.party_id p, l.item_id i, l.rate r
    from txn_lines l join transactions t on t.id=l.txn_id
    where t.kind=${lastKind}::txn_kind and t.status<>'cancelled' and t.party_id is not null and l.rate>0
    order by t.party_id, l.item_id, t.txn_date desc, t.id desc`;
  const rates: Record<string, number> = {};
  for (const r of last) rates[`${r.p}:${r.i}`] = r.r;
  for (const r of explicit) rates[`${r.p}:${r.i}`] = r.r; // explicit party rate wins
  const [{ n }] = await sql<{ n: string }[]>`select coalesce(prefix,'') || next_no::text n from doc_counters where kind=${kind}::txn_kind`;
  return { items, parties, rates, nextNumber: n ?? "1", shop: await loadShop() };
}

export type TxnRow = {
  id: number; kind: BillKind; number: string | null; txn_date: string; party_id: number | null; party: string | null; phone: string | null;
  total: number; paid: number; balance: number; extra_charge: number; extra_name: string | null; round_off: number; note: string | null;
  status: string; created_by: string | null; mode: string | null;
};

export async function loadTxn(id: number): Promise<TxnRow | null> {
  const [t] = await sql<TxnRow[]>`
    select t.id, t.kind::text kind, t.number, t.txn_date, t.party_id, p.name party, nullif(p.phone,'') phone, t.total, t.paid, t.balance,
      t.extra_charge, t.extra_name, t.round_off, t.note, t.status, t.created_by,
      (select string_agg(mode, '+') from txn_payments where txn_id=t.id) mode
    from transactions t left join parties p on p.id=t.party_id where t.id=${id}`;
  return (t as TxnRow) ?? null;
}

export async function loadReceipt(t: TxnRow): Promise<ReceiptData> {
  const lines = await sql<{ name: string; qty: number; unit: string; rate: number; amount: number }[]>`
    select i.name, l.qty, coalesce(l.unit, i.unit) unit, l.rate, l.amount
    from txn_lines l join items i on i.id=l.item_id where l.txn_id=${t.id} order by l.position, l.id`;
  let prev: number | null = null;
  if (t.party_id) {
    const [b] = await sql<{ balance: number }[]>`select balance from v_party_balance where party_id=${t.party_id}`;
    const [e] = await sql<{ effect: number }[]>`select coalesce(effect,0) effect from v_ledger where txn_id=${t.id}`;
    prev = Math.round(((b?.balance ?? 0) - (e?.effect ?? 0)) * 100) / 100;
  }
  const extra = Number(t.extra_charge);
  return {
    shop: await loadShop(), title: BILL_TITLES[t.kind] ?? t.kind, number: t.number ?? String(t.id), date: t.txn_date,
    partyName: t.party ?? "Cash sale", lines,
    subtotal: Math.round((t.total - extra - t.round_off) * 100) / 100, extraCharge: extra, extraName: t.extra_name ?? "", roundOff: t.round_off,
    total: t.total, paid: t.paid, mode: (t.mode ?? "").toUpperCase(), balance: t.balance, prevBalance: prev,
  };
}
