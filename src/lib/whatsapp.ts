import { inr } from "./format";

/** wa.me opens WhatsApp with the message ready, no paid API needed. */
export function waLink(phone: string, text: string) {
  const d = phone.replace(/\D/g, "").slice(-10);
  return `https://wa.me/91${d}?text=${encodeURIComponent(text)}`;
}

export function remindText(shop: string, party: string, amount: number) {
  return `Namaste ${party},\nThis is a friendly reminder from ${shop}. Your pending balance is ${inr(amount)}.\nKindly arrange the payment at your earliest convenience.\nThank you.`;
}
