import type { ReceiptData } from "./billing";
import { plain2 } from "./format";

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
