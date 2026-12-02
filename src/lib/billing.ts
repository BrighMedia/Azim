import { r2 } from "./format";

export type BillKind = "sale" | "purchase" | "purchase_order" | "sale_return" | "purchase_return";
export type PayMode = "cash" | "upi" | "cheque";
export type BillLine = { itemId: number; qty: number; rate: number; unit?: string | null };

/** Stock units in one unit of the line: 1 for the item's own unit, alt_factor for its second unit. */
export function unitFactor(item: { unit: string; altUnit?: string | null; altFactor?: number | null }, unit?: string | null): number {
  return unit && item.altUnit && unit === item.altUnit && item.altFactor && item.altFactor > 0 ? Number(item.altFactor) : 1;
}
export type BillInput = {
  kind: BillKind;
  id?: number;
  date: string;
  partyId: number | null;
  lines: BillLine[];
  extraCharge: number;
  extraName: string;
  received: number;
  mode: PayMode;
  note: string;
};

/** Invoice maths, shared by the browser form and the server so both always agree. */
export function computeTotals(lines: { qty: number; rate: number }[], extraCharge: number) {
  const subtotal = r2(lines.reduce((s, l) => s + r2(l.qty * l.rate), 0));
  const raw = r2(subtotal + extraCharge);
  const total = Math.round(raw);
  return { subtotal, total, roundOff: r2(total - raw) };
}

export type ShopInfo = { name: string; tagline?: string; phone?: string; address?: string; footer?: string };

export type ReceiptData = {
  shop: ShopInfo;
  title: string;
  number: string;
  date: string;
  partyName: string;
  lines: { name: string; qty: number; unit: string; rate: number; amount: number }[];
  subtotal: number;
  extraCharge: number;
  extraName: string;
  roundOff: number;
  total: number;
  paid: number;
  mode: string;
  balance: number;
  prevBalance: number | null;
};

export const BILL_TITLES: Record<string, string> = {
  sale: "Estimate", purchase: "Purchase bill", purchase_order: "Purchase order", sale_return: "Sale return", purchase_return: "Purchase return",
};

/** Paid / part paid / due for an estimate, from what is genuinely still unpaid (oldest bills are settled first). */
export function saleStatus(due: number, paid: number, balance: number): { label: string; tone: "ok" | "warn" | "due" } {
  if (due <= 0.5) return { label: "Paid", tone: "ok" };
  if (paid > 0 || due < balance - 0.5) return { label: "Part paid", tone: "warn" };
  return { label: "Due", tone: "due" };
}
