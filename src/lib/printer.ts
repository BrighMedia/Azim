// Browser-side printer access. WebUSB / Web Bluetooth only exist in Chrome and Edge,
// so everything here is feature-checked and the app falls back to the print dialog.
export type PrinterSettings = { method: "browser" | "usb" | "bluetooth" | "rawbt"; paper: "58" | "80" | "a4"; usb?: { vendorId: number; productId: number; name: string }; bt?: { name: string } };
const KEY = "ss.printer";

export const defaultPrinter: PrinterSettings = { method: "browser", paper: "80" };
export function loadPrinter(): PrinterSettings {
  try { return { ...defaultPrinter, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { return defaultPrinter; }
}
export function savePrinter(p: PrinterSettings) { localStorage.setItem(KEY, JSON.stringify(p)); }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
export const usbSupported = () => typeof navigator !== "undefined" && "usb" in navigator;
export const btSupported = () => typeof navigator !== "undefined" && "bluetooth" in navigator;

async function openUsb(dev: Any) {
  await dev.open();
  if (!dev.configuration) await dev.selectConfiguration(1);
  let best: { iface: number; ep: number } | null = null;
  for (const i of dev.configuration.interfaces) {
    for (const alt of i.alternates) {
      const out = alt.endpoints.find((e: Any) => e.direction === "out" && e.type === "bulk");
      if (out && (!best || alt.interfaceClass === 7)) best = { iface: i.interfaceNumber, ep: out.endpointNumber };
    }
  }
  if (!best) throw new Error("This USB device has no printer endpoint.");
  await dev.claimInterface(best.iface);
  return best;
}

/** Ask the browser to pick a USB printer. Must be called from a click. */
export async function usbPair(): Promise<{ vendorId: number; productId: number; name: string }> {
  const dev = await (navigator as Any).usb.requestDevice({ filters: [] });
  const info = { vendorId: dev.vendorId, productId: dev.productId, name: dev.productName || `USB ${dev.vendorId.toString(16)}:${dev.productId.toString(16)}` };
  const p = loadPrinter();
  savePrinter({ ...p, method: "usb", usb: info });
  return info;
}

export async function usbSend(bytes: Uint8Array) {
  const p = loadPrinter();
  if (!p.usb) throw new Error("No USB printer paired yet.");
  const devs: Any[] = await (navigator as Any).usb.getDevices();
  const dev = devs.find((d) => d.vendorId === p.usb!.vendorId && d.productId === p.usb!.productId);
  if (!dev) throw new Error("The USB printer is not connected. Check the cable or pair it again in Settings > Printers.");
  if (dev.opened) { try { await dev.close(); } catch { /* ignore */ } }
  const { ep } = await openUsb(dev);
  for (let i = 0; i < bytes.length; i += 4096) await dev.transferOut(ep, bytes.slice(i, i + 4096));
  try { await dev.close(); } catch { /* already closed */ }
}

const BT_SERVICE = "000018f0-0000-1000-8000-00805f9b34fb";
// The chosen printer is kept for as long as the app stays open, so only the first print asks which printer to use.
let btDevice: Any = null;
export async function btPair(): Promise<{ name: string }> {
  const dev = await (navigator as Any).bluetooth.requestDevice({ filters: [{ services: [BT_SERVICE] }] });
  btDevice = dev;
  const info = { name: dev.name || "Bluetooth printer" };
  savePrinter({ ...loadPrinter(), method: "bluetooth", bt: info });
  return info;
}
async function btFind(): Promise<Any> {
  if (btDevice) return btDevice;
  const bt = (navigator as Any).bluetooth;
  if (typeof bt.getDevices === "function") {
    try {
      const want = loadPrinter().bt?.name;
      const known: Any[] = await bt.getDevices();
      const d = known.find((x) => !want || x.name === want) ?? known[0];
      if (d) { btDevice = d; return d; }
    } catch { /* not supported in this browser */ }
  }
  btDevice = await bt.requestDevice({ filters: [{ services: [BT_SERVICE] }] });
  return btDevice;
}
export async function btSend(bytes: Uint8Array) {
  const dev = await btFind();
  const server = dev.gatt.connected ? dev.gatt : await dev.gatt.connect();
  const svc = await server.getPrimaryService(BT_SERVICE);
  const chars: Any[] = await svc.getCharacteristics();
  const ch = chars.find((c) => c.properties.writeWithoutResponse) ?? chars.find((c) => c.properties.write);
  if (!ch) throw new Error("No writable printer channel found.");
  const fast = ch.properties.writeWithoutResponse;
  for (let i = 0; i < bytes.length; i += 100) {
    const part = bytes.slice(i, i + 100);
    if (fast) await ch.writeValueWithoutResponse(part); else await ch.writeValue(part);
  }
  try { server.disconnect(); } catch { /* ignore */ }
}

export const isAndroid = () => typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

/** Hands the receipt to the free RawBT app on Android, which prints it on the paired printer without any dialog. */
export function rawbtSend(bytes: Uint8Array) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const b64 = btoa(bin);
  window.location.href = `intent:base64,${b64}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;`;
}

/** Print through a hidden frame so the normal print dialog opens without leaving the page. */
export function browserPrint(url: string) {
  const f = document.createElement("iframe");
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  f.src = url;
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 120000);
}
