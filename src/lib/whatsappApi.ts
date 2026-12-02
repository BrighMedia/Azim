import { inr } from "./format";
import type { DailyReport } from "./dailyReport";

// Sends the nightly summary to the owner through the WhatsApp Cloud API (Meta). Needs, on the server:
//   WHATSAPP_TOKEN     permanent access token of the WhatsApp Business app
//   WHATSAPP_PHONE_ID  the sending number's phone number id
//   OWNER_WHATSAPP     owner's number with country code, e.g. 919876543210
//   WHATSAPP_TEMPLATE  approved template name (body with 6 variables, see README). Without it a plain text is tried,
//                      which WhatsApp only delivers if the owner messaged that number in the last 24 hours.
export function whatsappConfigured() {
  return !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID && process.env.OWNER_WHATSAPP);
}

const clean = (s: string) => s.replace(/[\n\t]+/g, " · ").replace(/ {4,}/g, " ").slice(0, 900);

export async function sendDailySummary(r: DailyReport): Promise<{ ok: boolean; detail: string }> {
  if (!whatsappConfigured()) return { ok: false, detail: "WhatsApp is not set up (WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, OWNER_WHATSAPP)." };
  const d = r.data;
  const template = process.env.WHATSAPP_TEMPLATE;
  const body = template
    ? {
        messaging_product: "whatsapp", to: process.env.OWNER_WHATSAPP, type: "template",
        template: {
          name: template, language: { code: process.env.WHATSAPP_LANG || "en" },
          components: [{ type: "body", parameters: [
            r.date.split("-").reverse().join("-"),
            `${inr(d.sales.total)} (${d.sales.n} bills)`,
            `${inr(d.money.total)} (cash ${inr(d.money.cash)}, UPI ${inr(d.money.upi)})`,
            `purchases ${inr(d.purchases.total)}, expenses ${inr(d.expenses.total)}`,
            inr(d.owe.collect),
            clean(d.attention.length ? d.attention.join(" ") : "Nothing urgent."),
          ].map((text) => ({ type: "text", text: clean(String(text)) })) }],
        },
      }
    : { messaging_product: "whatsapp", to: process.env.OWNER_WHATSAPP, type: "text", text: { body: r.text } };
  const res = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_ID}/messages`, {
    method: "POST", headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const txt = await res.text();
  return { ok: res.ok, detail: res.ok ? "sent" : txt.slice(0, 300) };
}
