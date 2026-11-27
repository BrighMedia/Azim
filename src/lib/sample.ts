import type { ReceiptData, ShopInfo } from "./billing";

export function sampleReceipt(shop: ShopInfo): ReceiptData {
  return {
    shop, title: "Test print", number: "TEST", date: new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10), partyName: "Sample customer",
    lines: [{ name: "Sample item (bag)", qty: 2, unit: "Bag", rate: 1000, amount: 2000 }, { name: "Sample item (kg)", qty: 12.5, unit: "Kg", rate: 58, amount: 725 }],
    subtotal: 2725, extraCharge: 0, extraName: "", roundOff: 0, total: 2725, paid: 1000, mode: "CASH", balance: 1725, prevBalance: 500,
  };
}
