import type { ReceiptData } from "./billing";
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
    ${r.shop.address ? `<div class="c">${esc(r.shop.address)}</div>` : ""}
    ${r.shop.phone ? `<div class="c">Ph: ${esc(r.shop.phone)}</div>` : ""}
    ${hr}${row(`${esc(r.title)} ${esc(r.number)}`, dmy(r.date))}
    ${r.title === "Estimate" ? '<div class="c sm">ESTIMATE ONLY, NOT A TAX INVOICE</div>' : ""}
    <div>Party: ${esc(r.partyName)}</div>${hr}${lines}${hr}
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
    <div class="head"><div><div class="big b">${esc(r.shop.name.toUpperCase())}</div>${r.shop.tagline ? `<div>${esc(r.shop.tagline)}</div>` : ""}${r.shop.address ? `<div>${esc(r.shop.address)}</div>` : ""}${r.shop.phone ? `<div>Phone: ${esc(r.shop.phone)}</div>` : ""}</div>
    <div class="r"><div class="b" style="font-size:20px;text-transform:uppercase">${esc(r.title)}</div>${r.title === "Estimate" ? '<div class="sm">NOT A TAX INVOICE</div>' : ""}<div>No. ${esc(r.number)}</div><div>Date: ${dmy(r.date)}</div></div></div>
    <p>Billed to: <b style="font-size:15px">${esc(r.partyName)}</b></p>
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
