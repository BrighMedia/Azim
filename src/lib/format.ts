const inrFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const inrFmt2 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const qtyFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });

/** ₹6,55,841 style (Indian digit grouping). */
export function inr(n: number | null | undefined): string {
  const v = Number(n ?? 0);
  return (v < 0 ? "-₹" : "₹") + inrFmt.format(Math.abs(v));
}
export function inr2(n: number | null | undefined): string {
  const v = Number(n ?? 0);
  return (v < 0 ? "-₹" : "₹") + inrFmt2.format(Math.abs(v));
}
export function num(n: number | null | undefined): string {
  return qtyFmt.format(Number(n ?? 0));
}
export function plain2(n: number): string {
  return inrFmt2.format(n);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function dmy(d: string | null | undefined): string {
  if (!d) return "";
  const [y, m, day] = d.slice(0, 10).split("-");
  return `${Number(day)} ${MONTHS[Number(m) - 1]} ${y}`;
}
export function dmyShort(d: string): string {
  const [, m, day] = d.slice(0, 10).split("-");
  return `${Number(day)} ${MONTHS[Number(m) - 1]}`;
}
export function weekday(d: string): string {
  return new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { weekday: "long", timeZone: "UTC" });
}

/** Today in India, as YYYY-MM-DD, regardless of the server's time zone. */
export function todayIST(): string {
  return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}
export function monthStart(d: string): string {
  return d.slice(0, 7) + "-01";
}
export function addDays(d: string, n: number): string {
  const t = new Date(d + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const KIND_LABEL: Record<string, string> = {
  sale: "Estimate", purchase: "Purchase", payment_in: "Payment in", payment_out: "Payment out",
  sale_return: "Sale return", purchase_return: "Purchase return", purchase_order: "Purchase order",
  estimate: "Estimate", opening_balance: "Opening balance", expense: "Expense",
};
