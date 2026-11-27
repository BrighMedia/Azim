import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { REPORT_LIST, runReport } from "@/lib/reports";
import { monthStart, todayIST } from "@/lib/format";

export async function GET(req: Request) {
  const s = await getSession();
  if (!s || s.role !== "owner") return new NextResponse("Not allowed", { status: 403 });
  const u = new URL(req.url);
  const today = todayIST();
  const id = REPORT_LIST.some(([k]) => k === u.searchParams.get("r")) ? u.searchParams.get("r")! : "daybook";
  const rep = await runReport(id, u.searchParams.get("from") || monthStart(today), u.searchParams.get("to") || today);
  const esc = (v: unknown) => { const t = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const body = [rep.cols.map((c) => esc(c.label)).join(","), ...rep.rows.map((r) => rep.cols.map((c) => esc(r[c.key])).join(","))].join("\n");
  return new NextResponse("﻿" + body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${rep.id}-${todayIST()}.csv"` } });
}
