"use client";
import { useEffect, useState } from "react";
import { Btn, Card, CardTitle, Chip, Notice } from "./ui";
import { buildReceipt } from "@/lib/escpos";
import { browserPrint, btPair, btSend, btSupported, loadPrinter, savePrinter, usbPair, usbSend, usbSupported, type PrinterSettings } from "@/lib/printer";
import { sampleReceipt } from "@/lib/sample";
import type { ShopInfo } from "@/lib/billing";

export default function PrinterSetup({ shop }: { shop: ShopInfo }) {
  const [p, setP] = useState<PrinterSettings>({ method: "browser", paper: "80" });
  const [msg, setMsg] = useState("");
  const [usb, setUsb] = useState(false);
  const [bt, setBt] = useState(false);
  useEffect(() => { setP(loadPrinter()); setUsb(usbSupported()); setBt(btSupported()); }, []);
  const set = (patch: Partial<PrinterSettings>) => { const n = { ...p, ...patch }; setP(n); savePrinter(n); };
  const run = async (fn: () => Promise<void>) => { setMsg(""); try { await fn(); } catch (e) { setMsg(e instanceof Error ? e.message : "Something went wrong."); } };
  const sample = sampleReceipt(shop);

  const Option = ({ id, title, body, ok, children }: { id: PrinterSettings["method"]; title: string; body: string; ok: boolean; children?: React.ReactNode }) => (
    <Card className={p.method === id ? "border-brand" : ""}>
      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-[260px] flex-1">
          <div className="flex flex-wrap items-center gap-2.5"><h3 className="text-[16px] font-semibold">{title}</h3>{p.method === id ? <Chip tone="ok">In use</Chip> : null}{!ok ? <Chip tone="warn">Not available in this browser</Chip> : null}</div>
          <p className="mt-1.5 text-[#475569]">{body}</p>
        </div>
        <div className="flex flex-wrap gap-2">{children}</div>
      </div>
    </Card>
  );

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardTitle>Paper</CardTitle>
        <div role="group" aria-label="Paper width" className="flex w-fit gap-0.5 rounded-xl bg-[#E9EEF5] p-1">
          {(["58", "80", "a4"] as const).map((w) => (
            <button key={w} type="button" aria-pressed={p.paper === w} onClick={() => set({ paper: w })} className={`min-h-10 cursor-pointer rounded-[9px] border-0 px-[18px] ${p.paper === w ? "bg-white font-semibold text-ink" : "bg-transparent font-medium text-[#475569]"}`}>{w === "a4" ? "A4" : `${w} mm`}</button>
          ))}
        </div>
      </Card>
      <Option id="browser" ok title="Browser print dialog" body="Works with any printer installed on this computer, A4 or thermal, in every browser. The system print dialog opens each time unless Chrome is started in kiosk printing mode.">
        <Btn type="button" variant={p.method === "browser" ? "primary" : "outline"} onClick={() => set({ method: "browser" })}>Use this</Btn>
        <Btn type="button" variant="ghost" onClick={() => browserPrint(`/print-test?fmt=${p.paper === "58" ? "58" : "80"}&auto=1`)}>Test print</Btn>
      </Option>
      <Option id="usb" ok={usb} title="USB thermal printer, direct" body={`Prints instantly with no dialog and cuts the paper. ${p.usb ? `Paired: ${p.usb.name}.` : "Not paired yet."} Needs Chrome or Edge. On Windows the printer's USB interface must use the WinUSB driver.`}>
        <Btn type="button" variant="outline" disabled={!usb} onClick={() => run(async () => { const u = await usbPair(); setP(loadPrinter()); setMsg(`Paired ${u.name}.`); })}>{p.usb ? "Pair another" : "Pair printer"}</Btn>
        <Btn type="button" variant="ghost" disabled={!usb || !p.usb} onClick={() => run(async () => { await usbSend(buildReceipt(sample, p.paper === "58" ? 32 : 48)); setMsg("Test receipt sent."); })}>Test print</Btn>
      </Option>
      <Option id="bluetooth" ok={bt} title="Bluetooth thermal printer, 58 mm" body="For billing from an Android phone away from the counter. Needs Chrome on Android and a printer that supports Bluetooth low energy.">
        <Btn type="button" variant="outline" disabled={!bt} onClick={() => run(async () => { const b = await btPair(); setP(loadPrinter()); setMsg(`Selected ${b.name}.`); })}>Choose printer</Btn>
        <Btn type="button" variant="ghost" disabled={!bt} onClick={() => run(async () => { await btSend(buildReceipt(sample, 32)); setMsg("Test receipt sent."); })}>Test print</Btn>
      </Option>
      <Card>
        <h3 className="text-[16px] font-semibold">Network (LAN or Wi-Fi) printer</h3>
        <p className="mt-1.5 text-[#475569]">Browsers cannot reach a network printer directly. Share the printer from the counter PC and use the browser print dialog, or ask us to add a small print bridge for it.</p>
      </Card>
      {msg ? <div role="status"><Notice tone="warn">{msg}</Notice></div> : null}
      <Notice tone="ok">These choices are saved on this computer only. Set them up once on the billing PC.</Notice>
    </div>
  );
}
