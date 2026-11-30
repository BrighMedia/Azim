import { gzipSync } from "node:zlib";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { BACKUP_TABLES } from "@/lib/tables";
import { todayIST } from "@/lib/format";

export const dynamic = "force-dynamic";

/** Owner-only full backup: every table as JSON, compressed. Restore with scripts/restore.mjs. */
export async function GET() {
  const s = await getSession();
  if (!s || s.role !== "owner") return new NextResponse("Not allowed", { status: 403 });
  const rows = await Promise.all(BACKUP_TABLES.map((t) => sql.unsafe(`select * from public.${t}`)));
  const tables: Record<string, unknown[]> = {};
  BACKUP_TABLES.forEach((t, i) => (tables[t] = rows[i]));
  const body = gzipSync(JSON.stringify({ app: "ss-tradings-erp", exported_at: new Date().toISOString(), tables }));
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Disposition": `attachment; filename="ss-tradings-backup-${todayIST()}.json.gz"`,
      "Cache-Control": "no-store",
    },
  });
}
