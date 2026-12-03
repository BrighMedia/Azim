import type { ReceiptData, ShopInfo } from "./billing";
import { dmy, plain2 } from "./format";

// Prints a receipt straight from the data already on screen: no trip to the server, no waiting.
// The page is built as plain HTML with its own styles, so it prints the same on every phone and printer.

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

function thermal(r: ReceiptData, narrow: boolean): string {
  const row = (a: string, b: string, bold = false) => `<div class="row${bold ? " b" : ""}"><span>${a}</span><span>${b}</span></div>`;
  const hr = '<div class="hr"></div>';
  const lines = r.lines.map((l, i) => `<div style="margin-top:${i ? 4 : 0}px"><div class="b">${esc(l.name)}</div>${row(`${esc(l.qty)} ${esc(l.unit)} x ${plain2(l.rate)}`, plain2(l.amount))}</div>`).join("");
  const prev = r.prevBalance !== null && r.prevBalance !== 0
    ? `${hr}${row("Previous balance", plain2(r.prevBalance))}${row("Total outstanding", plain2(r.prevBalance + r.balance), true)}` : "";
  return `<div class="t" style="width:${narrow ? "48mm" : "72mm"}">
    <div class="c big b">${esc(r.shop.name.toUpperCase())}</div>
    ${r.shop.tagline ? `<div class="c">${esc(r.shop.tagline)}</div>` : ""}
    ${r.shop.phone ? `<div class="c">Ph: ${esc(r.shop.phone)}</div>` : ""}
    ${hr}<div class="c b" style="font-size:22px;letter-spacing:2px;text-transform:uppercase;line-height:1.2">${esc(r.title)}</div>
    <div class="c">No. ${esc(r.number)} · ${dmy(r.date)}</div>
    ${hr}<div class="c b" style="font-size:17px;line-height:1.3">${esc(r.partyName)}</div>${hr}${lines}${hr}
    ${r.extraCharge ? row(esc(r.extraName || "Extra"), plain2(r.extraCharge)) : ""}
    ${row("Subtotal", plain2(r.subtotal + r.extraCharge))}
    ${r.roundOff ? row("Round off", plain2(r.roundOff)) : ""}
    <div class="row b" style="font-size:15px;margin-top:4px"><span>TOTAL</span><span>${plain2(r.total)}</span></div>
    ${r.paid > 0 ? row(`Received (${esc(r.mode)})`, plain2(r.paid)) : ""}
    ${r.balance > 0 ? row("Balance due", plain2(r.balance), true) : ""}
    ${prev}${hr}<div class="c">${esc(r.shop.footer ?? "Thank you. Visit again.")}</div></div>`;
}

function a4(r: ReceiptData): string {
  const lines = r.lines.map((l, i) => `<tr><td>${i + 1}</td><td class="b">${esc(l.name)}</td><td class="r">${esc(l.qty)}</td><td>${esc(l.unit)}</td><td class="r">${plain2(l.rate)}</td><td class="r">${plain2(l.amount)}</td></tr>`).join("");
  const tr = (a: string, b: string, bold = false) => `<div class="row${bold ? " b" : ""}"><span>${a}</span><span>${b}</span></div>`;
  return `<div class="a">
    <div class="c" style="border-bottom:2px solid #000;padding-bottom:10px"><div class="b" style="font-size:24px">${esc(r.shop.name.toUpperCase())}</div>${r.shop.tagline ? `<div>${esc(r.shop.tagline)}</div>` : ""}${r.shop.phone ? `<div>Phone: ${esc(r.shop.phone)}</div>` : ""}</div>
    <div class="c b" style="font-size:30px;letter-spacing:4px;text-transform:uppercase;margin-top:14px">${esc(r.title)}</div>
    <div class="c">No. ${esc(r.number)} · Date: ${dmy(r.date)}</div>
    <div class="c b" style="font-size:20px;margin-top:10px">${esc(r.partyName)}</div>
    <table><thead><tr><th>#</th><th>Item</th><th class="r">Qty</th><th>Unit</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>${lines}</tbody></table>
    <div class="sum">${tr("Subtotal", plain2(r.subtotal))}${r.extraCharge ? tr(esc(r.extraName || "Extra"), plain2(r.extraCharge)) : ""}${r.roundOff ? tr("Round off", plain2(r.roundOff)) : ""}
    <div class="row b" style="font-size:16px;border-top:1px solid #000;padding-top:4px"><span>Total</span><span>Rs ${plain2(r.total)}</span></div>
    ${r.paid > 0 ? tr(`Received (${esc(r.mode)})`, plain2(r.paid)) : ""}${r.balance > 0 ? tr("Balance due", plain2(r.balance), true) : ""}
    ${r.prevBalance ? tr("Previous balance", plain2(r.prevBalance)) + tr("Total outstanding", plain2(r.prevBalance + r.balance), true) : ""}</div>
    <div class="c" style="margin-top:40px;border-top:1px solid #ccc;padding-top:10px">${esc(r.shop.footer ?? "Thank you. Visit again.")}</div></div>`;
}

const CSS = `*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#000}
.t{margin:0 auto;padding:3mm 2mm;font:12.5px/1.45 'Courier New',ui-monospace,monospace}
.a{font:13px/1.45 Arial,Helvetica,sans-serif}
.row{display:flex;justify-content:space-between;gap:8px}.b{font-weight:700}.c{text-align:center}.r{text-align:right}.big{font-size:16px}.sm{font-size:10.5px}
.hr{border-top:1px dashed #000;margin:6px 0}
.head{display:flex;justify-content:space-between;border-bottom:2px solid #000;padding-bottom:10px}
table{width:100%;border-collapse:collapse;margin-top:10px}th{text-align:left;border-bottom:1px solid #000;padding:6px 4px;font-size:11.5px;text-transform:uppercase}
td{padding:6px 4px;border-bottom:1px solid #ddd}th.r,td.r{text-align:right}
.sum{width:290px;margin:14px 0 0 auto}.sum .row{padding:2px 0}`;

export function receiptHtml(r: ReceiptData, fmt: "58" | "80" | "a4"): string {
  const page = fmt === "a4" ? "@page{size:A4;margin:12mm}" : `@page{size:${fmt}mm auto;margin:0}`;
  const body = fmt === "a4" ? a4(r) : thermal(r, fmt === "58");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.title)} ${esc(r.number)}</title><style>${page}${CSS}</style></head><body>${body}</body></html>`;
}

/** Opens the print dialog for this receipt at once, from a hidden frame inside the page. */
export function printNow(r: ReceiptData, fmt: "58" | "80" | "a4") {
  const f = document.createElement("iframe");
  f.setAttribute("aria-hidden", "true");
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  f.srcdoc = receiptHtml(r, fmt);
  f.onload = () => {
    const w = f.contentWindow;
    if (!w) return;
    w.focus();
    w.print();
    window.focus(); // give the keyboard back to the page (Esc closes the pop-up again)
  };
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 180000);
}

/* ───────────── Statement of dues: every unpaid bill and the total to pay ───────────── */

export type DuesData = {
  shop: ShopInfo; party: string; phone: string | null; date: string; balance: number;
  bills: { number: string | null; txn_date: string; total: number; due: number; age: number }[];
};

export function duesHtml(d: DuesData, fmt: "80" | "a4"): string {
  const billed = d.bills.reduce((a, b) => a + b.due, 0);
  const other = Math.round((d.balance - billed) * 100) / 100;
  const page = fmt === "a4" ? "@page{size:A4;margin:12mm}" : "@page{size:80mm auto;margin:0}";
  const ageTxt = (n: number) => (n >= 60 ? `${Math.round(n / 30)} mo` : `${n} d`);
  let body: string;
  if (fmt === "a4") {
    const rows = d.bills.map((b, i) => `<tr><td>${i + 1}</td><td class="b">Estimate ${esc(b.number ?? "")}</td><td>${dmy(b.txn_date)}</td><td class="r">${plain2(b.total)}</td><td class="r">${plain2(b.total - b.due)}</td><td class="r b">${plain2(b.due)}</td><td class="r">${ageTxt(b.age)}</td></tr>`).join("");
    body = `<div class="a">
      <div class="head"><div><div class="big b">${esc(d.shop.name.toUpperCase())}</div>${d.shop.tagline ? `<div>${esc(d.shop.tagline)}</div>` : ""}${d.shop.phone ? `<div>Phone: ${esc(d.shop.phone)}</div>` : ""}</div>
      <div class="r"><div class="b" style="font-size:20px">STATEMENT OF DUES</div><div>Date: ${dmy(d.date)}</div></div></div>
      <p>To: <b style="font-size:15px">${esc(d.party)}</b>${d.phone ? ` · ${esc(d.phone)}` : ""}</p>
      <table><thead><tr><th>#</th><th>Bill</th><th>Date</th><th class="r">Amount</th><th class="r">Paid</th><th class="r">Unpaid</th><th class="r">Age</th></tr></thead><tbody>${rows || '<tr><td colspan="7">No unpaid bills.</td></tr>'}</tbody></table>
      <div class="sum">${d.bills.length ? `<div class="row"><span>Unpaid bills (${d.bills.length})</span><span>${plain2(billed)}</span></div>` : ""}
      ${Math.abs(other) >= 0.5 ? `<div class="row"><span>${other > 0 ? "Older balance and adjustments" : "Advance / credit"}</span><span>${plain2(other)}</span></div>` : ""}
      <div class="row b" style="font-size:18px;border-top:2px solid #000;padding-top:6px;margin-top:4px"><span>TOTAL TO PAY</span><span>Rs ${plain2(Math.max(d.balance, 0))}</span></div></div>
      <div class="c" style="margin-top:40px;border-top:1px solid #ccc;padding-top:10px">Kindly arrange the payment at the earliest. Thank you.</div></div>`;
  } else {
    const row = (a: string, b: string, bold = false) => `<div class="row${bold ? " b" : ""}"><span>${a}</span><span>${b}</span></div>`;
    const lines = d.bills.map((b) => `<div style="margin-top:4px">${row(`Est ${esc(b.number ?? "")} · ${dmy(b.txn_date)}`, plain2(b.due), true)}${b.due < b.total - 0.5 ? `<div class="sm">of ${plain2(b.total)}, part paid</div>` : ""}</div>`).join("");
    body = `<div class="t" style="width:72mm">
      <div class="c big b">${esc(d.shop.name.toUpperCase())}</div>${d.shop.phone ? `<div class="c">Ph: ${esc(d.shop.phone)}</div>` : ""}
      <div class="hr"></div><div class="c b">STATEMENT OF DUES</div><div class="c">${dmy(d.date)}</div>
      <div>Party: ${esc(d.party)}</div><div class="hr"></div>
      ${lines || "<div>No unpaid bills.</div>"}
      ${Math.abs(other) >= 0.5 ? `<div class="hr"></div>${row(other > 0 ? "Older balance" : "Advance", plain2(other))}` : ""}
      <div class="hr"></div><div class="row b" style="font-size:16px"><span>TOTAL TO PAY</span><span>${plain2(Math.max(d.balance, 0))}</span></div>
      <div class="hr"></div><div class="c">Kindly arrange the payment. Thank you.</div></div>`;
  }
  return `<!doctype html><html><head><meta charset="utf-8"><title>Dues ${esc(d.party)}</title><style>${page}${CSS}</style></head><body>${body}</body></html>`;
}

/** WhatsApp text: every unpaid bill and the total. */
export function duesText(d: DuesData): string {
  const lines = d.bills.slice(0, 15).map((b) => `• Estimate ${b.number ?? ""} (${dmy(b.txn_date)}): ₹${plain2(b.due)}`);
  return [`Namaste ${d.party},`, `Your pending bills with ${d.shop.name} as on ${dmy(d.date)}:`, "", ...lines, d.bills.length > 15 ? `…and ${d.bills.length - 15} more` : "", "",
    `*Total to pay: ₹${plain2(Math.max(d.balance, 0))}*`, "", "Kindly arrange the payment at the earliest. Thank you."].filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n");
}

export function printHtml(html: string) {
  const f = document.createElement("iframe");
  f.setAttribute("aria-hidden", "true");
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  f.srcdoc = html;
  f.onload = () => { const w = f.contentWindow; if (!w) return; w.focus(); w.print(); window.focus(); };
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 180000);
}

/* ───────────── Payment receipt (money received or paid) ───────────── */

export type PaymentPrint = { shop: ShopInfo; party: string; kind: "payment_in" | "payment_out"; number: string | null; date: string; amount: number; mode: string | null; note: string | null; balanceAfter: number };

export function paymentHtml(p: PaymentPrint, fmt: "80" | "a4"): string {
  const title = p.kind === "payment_in" ? "PAYMENT RECEIPT" : "PAYMENT VOUCHER";
  const row = (a: string, b: string, bold = false) => `<div class="row${bold ? " b" : ""}"><span>${a}</span><span>${b}</span></div>`;
  const bal = p.balanceAfter > 0.5 ? row("Balance still due", plain2(p.balanceAfter), true) : p.balanceAfter < -0.5 ? row("Advance with us", plain2(-p.balanceAfter)) : row("Balance", "0.00");
  const inner = `
    <div class="c big b">${esc(p.shop.name.toUpperCase())}</div>${p.shop.tagline ? `<div class="c">${esc(p.shop.tagline)}</div>` : ""}${p.shop.phone ? `<div class="c">Ph: ${esc(p.shop.phone)}</div>` : ""}
    <div class="hr"></div><div class="c b" style="font-size:${fmt === "a4" ? 26 : 18}px;letter-spacing:2px">${title}</div>
    <div class="c">No. ${esc(p.number ?? "")} · ${dmy(p.date)}</div>
    <div class="hr"></div><div class="c b" style="font-size:${fmt === "a4" ? 20 : 16}px">${esc(p.party)}</div><div class="hr"></div>
    <div class="row b" style="font-size:${fmt === "a4" ? 20 : 16}px"><span>${p.kind === "payment_in" ? "Received" : "Paid"}</span><span>${plain2(p.amount)}</span></div>
    ${p.mode ? row("Mode", esc(p.mode.toUpperCase())) : ""}${p.note ? `<div class="sm" style="margin-top:4px">${esc(p.note)}</div>` : ""}
    <div class="hr"></div>${bal}<div class="hr"></div><div class="c">Thank you.</div>`;
  const page = fmt === "a4" ? "@page{size:A4;margin:14mm}" : "@page{size:80mm auto;margin:0}";
  const body = fmt === "a4" ? `<div class="a" style="max-width:520px;margin:0 auto">${inner}</div>` : `<div class="t" style="width:72mm">${inner}</div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title} ${esc(p.number ?? "")}</title><style>${page}${CSS}</style></head><body>${body}</body></html>`;
}
