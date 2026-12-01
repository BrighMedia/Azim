"use client";
import { useEffect, useRef, useState } from "react";
import { Btn, Icon } from "./ui";
import type { ReceiptData } from "@/lib/billing";
import { buildReceipt } from "@/lib/escpos";
import { btSend, loadPrinter, usbSend, usbSupported, btSupported } from "@/lib/printer";
import { printNow } from "@/lib/printdoc";

export default function PrintActions({ receipt, auto }: { id?: number; receipt: ReceiptData; auto?: boolean }) {
  const [msg, setMsg] = useState("");
  const done = useRef(false);

  async function print(fmt?: "58" | "80" | "a4") {
    const p = loadPrinter();
    const paper = fmt ?? p.paper;
    if (paper !== "a4") {
      try {
        if (p.method === "usb" && usbSupported()) { await usbSend(buildReceipt(receipt, paper === "58" ? 32 : 48)); setMsg("Sent to the thermal printer."); return; }
        if (p.method === "bluetooth" && btSupported()) { await btSend(buildReceipt(receipt, 32)); setMsg("Sent to the Bluetooth printer."); return; }
      } catch (e) {
        setMsg(`${e instanceof Error ? e.message : "Printer error."} Opening the print dialog instead.`);
      }
    }
    // Prints from the data already on screen, so the dialog opens at once.
    printNow(receipt, paper);
  }

  useEffect(() => {
    if (auto && !done.current) { done.current = true; void print(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Btn type="button" onClick={() => print()}><Icon name="printer" />Print receipt</Btn>
      <Btn type="button" variant="outline" onClick={() => print("a4")}>Print A4 estimate</Btn>
      {msg ? <span role="status" className="text-[13px] text-muted">{msg}</span> : null}
    </div>
  );
}
