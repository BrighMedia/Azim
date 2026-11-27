import { r2 } from "./format";

export type BillKind = "sale" | "purchase" | "purchase_order" | "sale_return" | "purchase_return";
export type PayMode = "cash" | "upi" | "cheque";
export type BillLine = { itemId: number; qty: number; rate: number; unit?: string | null };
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
  sale: "Invoice", purchase: "Purchase bill", purchase_order: "Purchase order", sale_return: "Sale return", purchase_return: "Purchase return",
};
