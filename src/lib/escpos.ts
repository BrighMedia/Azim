import type { ReceiptData } from "./billing";
import { plain2 } from "./format";
import type { DuesData, PaymentPrint } from "./printdoc";

const ESC = 0x1b;
const GS = 0x1d;

const ascii = (s: string) =>
  s.replace(/₹/g, "Rs ").normalize("NFKD").replace(/[^\x20-\x7e]/g, "?");

function pair(left: string, right: string, cols: number) {
  const gap = cols - left.length - right.length;
  if (gap >= 1) return left + " ".repeat(gap) + right;
  return left.slice(0, Math.max(0, cols - right.length - 1)) + " " + right;
}

function wrap(s: string, cols: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const w of s.split(" ")) {
    if ((cur + " " + w).trim().length > cols) { out.push(cur.trim()); cur = w; } else cur = (cur + " " + w).trim();
  }
  if (cur) out.push(cur);
  return out;
}

/** Build a plain ESC/POS receipt (works on almost every thermal printer). 48 columns = 80 mm, 32 = 58 mm. */
export function buildReceipt(r: ReceiptData, cols = 48): Uint8Array {
  const bytes: number[] = [];
  const raw = (...b: number[]) => bytes.push(...b);
  const text = (s: string) => { for (const ch of ascii(s)) bytes.push(ch.charCodeAt(0)); bytes.push(0x0a); };
  const rule = () => text("-".repeat(cols));

  raw(ESC, 0x40);                       // initialise
  raw(ESC, 0x61, 1);                    // centre
  raw(GS, 0x21, 0x11); raw(ESC, 0x45, 1);
  text(r.shop.name.toUpperCase());
  raw(GS, 0x21, 0x00); raw(ESC, 0x45, 0);
  if (r.shop.tagline) text(r.shop.tagline);
  if (r.shop.phone) text(`Ph: ${r.shop.phone}`);
  rule();
  raw(GS, 0x21, 0x11); raw(ESC, 0x45, 1); // double width and height, bold
  text(r.title.toUpperCase());
  raw(GS, 0x21, 0x00); raw(ESC, 0x45, 0);
  text(`No. ${r.number}  ${r.date.split("-").reverse().join("-")}`);
  rule();
  raw(GS, 0x21, 0x01); raw(ESC, 0x45, 1); // double height, bold
  wrap(r.partyName, cols).forEach(text);
  raw(GS, 0x21, 0x00); raw(ESC, 0x45, 0);
  raw(ESC, 0x61, 0);                    // left
  rule();
  for (const l of r.lines) {
    raw(ESC, 0x45, 1); wrap(l.name, cols).forEach(text); raw(ESC, 0x45, 0);
    text(pair(`${l.qty} ${l.unit} x ${plain2(l.rate)}`, plain2(l.amount), cols));
  }
  rule();
  if (r.extraCharge) text(pair(r.extraName || "Extra", plain2(r.extraCharge), cols));
  if (r.roundOff) text(pair("Round off", plain2(r.roundOff), cols));
  raw(ESC, 0x45, 1); raw(GS, 0x21, 0x01);
  text(pair("TOTAL", plain2(r.total), cols));
  raw(GS, 0x21, 0x00); raw(ESC, 0x45, 0);
  if (r.paid > 0) text(pair(`Received (${r.mode})`, plain2(r.paid), cols));
  if (r.balance > 0) { raw(ESC, 0x45, 1); text(pair("Balance due", plain2(r.balance), cols)); raw(ESC, 0x45, 0); }
  if (r.prevBalance) {
    rule();
    text(pair("Previous balance", plain2(r.prevBalance), cols));
    raw(ESC, 0x45, 1); text(pair("Total outstanding", plain2(r.prevBalance + r.balance), cols)); raw(ESC, 0x45, 0);
  }
  rule();
  raw(ESC, 0x61, 1);
  text(r.shop.footer ?? "Thank you. Visit again.");
  raw(ESC, 0x64, 4);                    // feed 4 lines
  raw(GS, 0x56, 0x42, 0x00);            // partial cut
  return new Uint8Array(bytes);
}

/* ───────────── Statement of dues and payment receipts, same look as the bill ───────────── */

function writer(cols: number) {
  const bytes: number[] = [];
  const raw = (...b: number[]) => { bytes.push(...b); };
  const text = (s: string) => { for (const ch of ascii(s)) bytes.push(ch.charCodeAt(0)); bytes.push(0x0a); };
  const rule = () => text("-".repeat(cols));
  const bold = (on: boolean) => raw(ESC, 0x45, on ? 1 : 0);
  const size = (n: 0 | 1 | 0x11) => raw(GS, 0x21, n);
  const align = (a: 0 | 1) => raw(ESC, 0x61, a);
  const head = (shop: DuesData["shop"], title: string, sub: string) => {
    raw(ESC, 0x40); align(1);
    size(0x11); bold(true); text(shop.name.toUpperCase()); size(0); bold(false);
    if (shop.tagline) text(shop.tagline);
    if (shop.phone) text(`Ph: ${shop.phone}`);
    rule();
    size(0x11); bold(true); wrap(title, Math.floor(cols / 2)).forEach(text); size(0); bold(false);
    text(sub);
  };
  const end = () => { raw(ESC, 0x64, 4); raw(GS, 0x56, 0x42, 0x00); return new Uint8Array(bytes); };
  return { raw, text, rule, bold, size, align, head, end };
}

const dmyp = (d: string) => d.split("-").reverse().join("-");

export function buildDues(d: DuesData, cols = 48): Uint8Array {
  const w = writer(cols);
  const billed = d.bills.reduce((a, b) => a + b.due, 0);
  const other = Math.round((d.balance - billed) * 100) / 100;
  w.head(d.shop, "DUES", `Statement as on ${dmyp(d.date)}`);
  w.rule();
  w.size(1); w.bold(true); wrap(d.party, cols).forEach(w.text); w.size(0); w.bold(false);
  w.align(0); w.rule();
  if (!d.bills.length) w.text("No unpaid bills.");
  for (const b of d.bills) {
    w.bold(true); w.text(pair(`Est ${b.number ?? ""}  ${dmyp(b.txn_date)}`, plain2(b.due), cols)); w.bold(false);
    if (b.due < b.total - 0.5) w.text(`  of ${plain2(b.total)}, part paid`);
  }
  if (Math.abs(other) >= 0.5) { w.rule(); w.text(pair(other > 0 ? "Older balance" : "Advance", plain2(other), cols)); }
  w.rule();
  w.bold(true); w.size(1); w.text(pair("TOTAL TO PAY", plain2(Math.max(d.balance, 0)), cols)); w.size(0); w.bold(false);
  w.rule(); w.align(1);
  w.text("Kindly arrange the payment. Thank you.");
  return w.end();
}

export function buildPayment(p: PaymentPrint, cols = 48): Uint8Array {
  const w = writer(cols);
  w.head(p.shop, p.kind === "payment_in" ? "RECEIPT" : "VOUCHER", `No. ${p.number ?? ""}  ${dmyp(p.date)}`);
  w.rule();
  w.size(1); w.bold(true); wrap(p.party, cols).forEach(w.text); w.size(0); w.bold(false);
  w.align(0); w.rule();
  w.bold(true); w.size(1); w.text(pair(p.kind === "payment_in" ? "Received" : "Paid", plain2(p.amount), cols)); w.size(0); w.bold(false);
  if (p.mode) w.text(pair("Mode", p.mode.toUpperCase(), cols));
  if (p.note) wrap(p.note, cols).forEach(w.text);
  w.rule();
  if (p.balanceAfter > 0.5) { w.bold(true); w.text(pair("Balance still due", plain2(p.balanceAfter), cols)); w.bold(false); }
  else if (p.balanceAfter < -0.5) w.text(pair("Advance with us", plain2(-p.balanceAfter), cols));
  else w.text(pair("Balance", "0.00", cols));
  w.rule(); w.align(1); w.text("Thank you.");
  return w.end();
}
