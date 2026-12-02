import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { storeBackup } from "@/lib/backup";
import { buildDailyReport } from "@/lib/dailyReport";
import { sendDailySummary, whatsappConfigured } from "@/lib/whatsappApi";
import { todayIST } from "@/lib/format";
import { audit } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/**
 * The nightly job: back up every table (30 kept) and, if WhatsApp is set up, send the owner the day's summary.
 * Called by Vercel Cron (Authorization: Bearer CRON_SECRET) or by the Netlify scheduled function (?token=REPORT_TOKEN).
 */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const okCron = !!process.env.CRON_SECRET && same(auth, `Bearer ${process.env.CRON_SECRET}`);
  const okToken = !!process.env.REPORT_TOKEN && !!token && same(token, process.env.REPORT_TOKEN);
  if (!okCron && !okToken) return NextResponse.json({ error: "Not allowed" }, { status: 401 });

  const out: Record<string, unknown> = {};
  try { out.backup = await storeBackup("auto"); } catch (e) { out.backup = { error: e instanceof Error ? e.message : String(e) }; }
  if (whatsappConfigured()) {
    try { out.whatsapp = await sendDailySummary(await buildDailyReport(todayIST())); } catch (e) { out.whatsapp = { error: e instanceof Error ? e.message : String(e) }; }
  } else out.whatsapp = "not set up";
  await audit("nightly job", "nightly", "system", todayIST(), out).catch(() => {});
  return NextResponse.json(out);
}
