// Browser-side printer access. WebUSB / Web Bluetooth only exist in Chrome and Edge,
// so everything here is feature-checked and the app falls back to the print dialog.
export type PrinterSettings = { method: "browser" | "usb" | "bluetooth"; paper: "58" | "80" | "a4"; usb?: { vendorId: number; productId: number; name: string }; bt?: { name: string } };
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
  if (!dev) throw new Error("The paired printer is not connected. Plug it in or pair again.");
  const { ep } = await openUsb(dev);
  for (let i = 0; i < bytes.length; i += 4096) await dev.transferOut(ep, bytes.slice(i, i + 4096));
  try { await dev.close(); } catch { /* already closed */ }
}

const BT_SERVICE = "000018f0-0000-1000-8000-00805f9b34fb";
export async function btPair(): Promise<{ name: string }> {
  const dev = await (navigator as Any).bluetooth.requestDevice({ filters: [{ services: [BT_SERVICE] }] });
  const info = { name: dev.name || "Bluetooth printer" };
  savePrinter({ ...loadPrinter(), method: "bluetooth", bt: info });
  return info;
}
export async function btSend(bytes: Uint8Array) {
  const dev = await (navigator as Any).bluetooth.requestDevice({ filters: [{ services: [BT_SERVICE] }] });
  const server = await dev.gatt.connect();
  const svc = await server.getPrimaryService(BT_SERVICE);
  const chars = await svc.getCharacteristics();
  const ch = chars.find((c: Any) => c.properties.write || c.properties.writeWithoutResponse);
  if (!ch) throw new Error("No writable printer channel found.");
  for (let i = 0; i < bytes.length; i += 100) await ch.writeValueWithoutResponse(bytes.slice(i, i + 100));
  server.disconnect();
}

/** Print through a hidden frame so the normal print dialog opens without leaving the page. */
export function browserPrint(url: string) {
  const f = document.createElement("iframe");
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  f.src = url;
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 120000);
}
