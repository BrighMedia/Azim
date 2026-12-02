import { notFound } from "next/navigation";
import { sql } from "./db";
import { loadBillFormData, loadTxn } from "./billdata";
import type { BillCopy, BillInitial } from "@/components/BillForm";

export async function loadEdit(id: number, kinds: string[], kind: "sale" | "purchase" | "purchase_order") {
  const t = await loadTxn(id);
  if (!t || !kinds.includes(t.kind) || t.status === "cancelled") notFound();
  const [lines, d, [eff]] = await Promise.all([
    sql<{ itemId: number; qty: number; rate: number; unit: string | null }[]>`select item_id "itemId", qty, rate, unit from txn_lines where txn_id=${id} order by position, id`,
    loadBillFormData(kind),
    sql<{ effect: number }[]>`select coalesce(effect,0) effect from v_ledger where txn_id=${id}`,
  ]);
  const [pm] = await sql<{ mode: "cash" | "upi" | "cheque" }[]>`select mode from txn_payments where txn_id=${id} limit 1`;
  const initial: BillInitial = {
    id, number: t.number ?? String(id), date: t.txn_date, partyId: t.party_id, lines, extraCharge: t.extra_charge, extraName: t.extra_name ?? "Coolie",
    received: t.paid, mode: pm?.mode ?? "cash", note: t.note ?? "", ownEffect: eff?.effect ?? 0,
  };
  return { initial, d };
}

/** A bill to copy into a new estimate (Duplicate). Cancelled bills can be copied too. */
export async function loadCopy(id: number): Promise<BillCopy | null> {
  const [[t], lines] = await Promise.all([
    sql<{ number: string | null; party_id: number | null; extra_charge: number; extra_name: string | null; note: string | null; kind: string }[]>`
      select number, party_id, extra_charge, extra_name, note, kind::text kind from transactions where id=${id}`,
    sql<{ itemId: number; qty: number; rate: number; unit: string | null }[]>`select item_id "itemId", qty, rate, unit from txn_lines where txn_id=${id} order by position, id`,
  ]);
  if (!t || t.kind !== "sale") return null;
  return { partyId: t.party_id, lines, extraCharge: t.extra_charge, extraName: t.extra_name ?? "Coolie", note: t.note ?? "", from: t.number ?? String(id) };
}
