"use client";
import type { ReceiptData } from "./billing";
import { buildDues, buildPayment, buildReceipt } from "./escpos";
import { btSend, btSupported, loadPrinter, rawbtSend, usbSend, usbSupported } from "./printer";
import { duesHtml, paymentHtml, printHtml, receiptHtml, type DuesData, type PaymentPrint } from "./printdoc";

export type PrintDoc = { kind: "receipt"; r: ReceiptData } | { kind: "dues"; d: DuesData } | { kind: "payment"; p: PaymentPrint };

function toast(msg: string, bad = false) {
  if (typeof document === "undefined") return;
  document.getElementById("ss-print-toast")?.remove();
  const el = document.createElement("div");
  el.id = "ss-print-toast";
  el.setAttribute("role", "status");
  el.textContent = msg;
  el.style.cssText = `position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999;max-width:92vw;padding:12px 18px;border-radius:12px;font:600 14px/1.4 system-ui,sans-serif;color:#fff;background:${bad ? "#B42318" : "#0F7B3F"};box-shadow:0 8px 24px rgba(15,23,42,.25)`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), bad ? 6000 : 2500);
}

function bytesFor(doc: PrintDoc, cols: number) {
  if (doc.kind === "receipt") return buildReceipt(doc.r, cols);
  if (doc.kind === "dues") return buildDues(doc.d, cols);
  return buildPayment(doc.p, cols);
}

function htmlFor(doc: PrintDoc, fmt: "58" | "80" | "a4") {
  if (doc.kind === "receipt") return receiptHtml(doc.r, fmt);
  const f = fmt === "a4" ? "a4" : "80";
  return doc.kind === "dues" ? duesHtml(doc.d, f) : paymentHtml(doc.p, f);
}

/**
 * Every Print button in the app comes here.
 * With a thermal printer set up on this device (USB, Bluetooth or the RawBT app), the slip goes straight to it: no dialog.
 * A4, or no printer set up, opens the normal print dialog. If the direct printer fails, the dialog opens instead.
 */
export async function printDoc(doc: PrintDoc, want?: "a4"): Promise<void> {
  const p = loadPrinter();
  const paper = want ?? p.paper;
  if (paper !== "a4" && p.method !== "browser") {
    const cols = paper === "58" ? 32 : 48;
    try {
      if (p.method === "usb" && usbSupported()) { await usbSend(bytesFor(doc, cols)); toast("Sent to the printer"); return; }
      if (p.method === "bluetooth" && btSupported()) { await btSend(bytesFor(doc, cols)); toast("Sent to the printer"); return; }
      if (p.method === "rawbt") { rawbtSend(bytesFor(doc, cols)); return; }
    } catch (e) {
      const m = e instanceof Error ? e.message : "Printer error.";
      if (/cancel|chooser|user gesture/i.test(m)) return; // the person closed the printer picker
      toast(`${m} Opening the print dialog instead.`, true);
    }
  }
  printHtml(htmlFor(doc, paper));
}
