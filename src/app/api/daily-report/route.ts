import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { buildDailyReport } from "@/lib/dailyReport";
import { todayIST } from "@/lib/format";

export const dynamic = "force-dynamic";

/** For n8n or any scheduler: GET /api/daily-report?token=SECRET[&date=YYYY-MM-DD] returns the message text and the raw numbers. */
export async function GET(req: Request) {
  const secret = process.env.REPORT_TOKEN;
  if (!secret) return NextResponse.json({ error: "REPORT_TOKEN is not set on the server." }, { status: 503 });
  const u = new URL(req.url);
  const given = Buffer.from(u.searchParams.get("token") ?? "");
  const want = Buffer.from(secret);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const d = u.searchParams.get("date");
  const date = d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : todayIST();
  return NextResponse.json(await buildDailyReport(date));
}
