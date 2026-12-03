"use client";
import { useEffect, useRef, useState } from "react";
import { Btn, Icon } from "./ui";
import type { ReceiptData } from "@/lib/billing";
import { printDoc } from "@/lib/directPrint";

export default function PrintActions({ receipt, auto }: { id?: number; receipt: ReceiptData; auto?: boolean }) {
  const [busy, setBusy] = useState(false);
  const done = useRef(false);

  async function print(want?: "a4") {
    setBusy(true);
    try { await printDoc({ kind: "receipt", r: receipt }, want); } finally { setBusy(false); }
  }

  useEffect(() => {
    if (auto && !done.current) { done.current = true; void print(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Btn type="button" disabled={busy} onClick={() => print()}><Icon name="printer" />Print receipt</Btn>
      <Btn type="button" variant="outline" disabled={busy} onClick={() => print("a4")}>Print A4 estimate</Btn>
    </div>
  );
}
