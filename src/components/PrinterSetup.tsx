"use client";
import { useEffect, useState } from "react";
import { Btn, Card, CardTitle, Chip, Notice } from "./ui";
import { buildReceipt } from "@/lib/escpos";
import { browserPrint, btPair, btSend, btSupported, isAndroid, loadPrinter, rawbtSend, savePrinter, usbPair, usbSend, usbSupported, type PrinterSettings } from "@/lib/printer";
import { sampleReceipt } from "@/lib/sample";
import type { ShopInfo } from "@/lib/billing";

export default function PrinterSetup({ shop }: { shop: ShopInfo }) {
  const [p, setP] = useState<PrinterSettings>({ method: "browser", paper: "80" });
  const [msg, setMsg] = useState("");
  const [usb, setUsb] = useState(false);
  const [bt, setBt] = useState(false);
  const [android, setAndroid] = useState(false);
  const [copied, setCopied] = useState(false);
  const [appUrl, setAppUrl] = useState("https://ss-tradings-erp.vercel.app");
  useEffect(() => { setP(loadPrinter()); setUsb(usbSupported()); setBt(btSupported()); setAndroid(isAndroid()); setAppUrl(window.location.origin); }, []);
  const cols = p.paper === "58" ? 32 : 48;
  const shortcut = `"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --kiosk-printing --app=${appUrl}`;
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
        <Btn type="button" variant="ghost" disabled={!usb || !p.usb} onClick={() => run(async () => { await usbSend(buildReceipt(sample, cols)); setMsg("Test receipt sent."); })}>Test print</Btn>
      </Option>
      <Option id="rawbt" ok={android} title="Android phone or tablet: RawBT app (easiest)" body="Install the free RawBT app from the Play Store and connect your Bluetooth or USB thermal printer inside it once. After that every Print in this app goes straight to the printer, no dialog. Best choice for billing from an Android tablet or phone.">
        <Btn type="button" variant={p.method === "rawbt" ? "primary" : "outline"} onClick={() => set({ method: "rawbt" })}>Use this</Btn>
        <Btn type="button" variant="ghost" onClick={() => rawbtSend(buildReceipt(sample, cols))}>Test print</Btn>
      </Option>
      <Option id="bluetooth" ok={bt} title="Bluetooth thermal printer, direct" body={`Prints from Chrome on Android with no extra app, if the printer supports Bluetooth low energy. ${p.bt ? `Chosen: ${p.bt.name}.` : "Not chosen yet."} The printer is asked for once each time the app is opened. If your printer does not show up here, use RawBT above.`}>
        <Btn type="button" variant={p.method === "bluetooth" ? "primary" : "outline"} disabled={!bt} onClick={() => run(async () => { const b = await btPair(); setP(loadPrinter()); setMsg(`Selected ${b.name}.`); })}>{p.bt ? "Choose again" : "Choose printer"}</Btn>
        <Btn type="button" variant="ghost" disabled={!bt} onClick={() => run(async () => { await btSend(buildReceipt(sample, cols)); setMsg("Test receipt sent."); })}>Test print</Btn>
      </Option>
      <Card>
        <h3 className="text-[16px] font-semibold">Windows counter PC: no dialog with any printer (A4 or thermal)</h3>
        <p className="mt-1.5 text-[#475569]">Keep &ldquo;Browser print dialog&rdquo; selected above, then open the app from a desktop shortcut that turns on Chrome&apos;s silent printing. Every Print then goes straight to the Windows <b>default printer</b>.</p>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[#334155]">
          <li>In Windows Settings &rsaquo; Printers, set the counter printer as the default, and set its paper size there (80 mm roll or A4).</li>
          <li>Right-click the desktop &rsaquo; New &rsaquo; Shortcut, paste the line below, name it <b>S.S Tradings</b>.</li>
          <li>Close every Chrome window, then always open the app from this shortcut.</li>
        </ol>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <code className="block min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-lg bg-[#F1F5F9] px-3 py-2.5 text-[13px]">{shortcut}</code>
          <Btn type="button" variant="outline" onClick={() => { void navigator.clipboard?.writeText(shortcut).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }); }}>{copied ? "Copied" : "Copy"}</Btn>
        </div>
        <p className="mt-2 text-[13px] text-muted">Using Edge? Replace the Chrome path with &quot;C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe&quot;. Silent printing always uses the default printer, so with two printers (thermal and A4) the A4 button also goes to the default one.</p>
      </Card>
      <Card>
        <h3 className="text-[16px] font-semibold">Network (LAN or Wi-Fi) printer</h3>
        <p className="mt-1.5 text-[#475569]">Browsers cannot reach a network printer directly. Share the printer from the counter PC and use the browser print dialog, or ask us to add a small print bridge for it.</p>
      </Card>
      {msg ? <div role="status"><Notice tone="warn">{msg}</Notice></div> : null}
      <Notice tone="ok">These choices are saved on this device only. Set them up once on each phone, tablet or PC that prints. iPhone and iPad cannot print without the dialog.</Notice>
    </div>
  );
}
