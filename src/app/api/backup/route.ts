import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { buildBackup } from "@/lib/backup";
import { todayIST } from "@/lib/format";

export const dynamic = "force-dynamic";

/** Owner-only full backup: every table as JSON, compressed. Restore with scripts/restore.mjs. */
export async function GET() {
  const s = await getSession();
  if (!s || s.role !== "owner") return new NextResponse("Not allowed", { status: 403 });
  const body = await buildBackup();
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Disposition": `attachment; filename="ss-tradings-backup-${todayIST()}.json.gz"`,
      "Cache-Control": "no-store",
    },
  });
}
