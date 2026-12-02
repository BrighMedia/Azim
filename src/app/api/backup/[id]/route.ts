import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Download one of the stored nightly backups (owner only). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s || s.role !== "owner") return new NextResponse("Not allowed", { status: 403 });
  const { id } = await ctx.params;
  const [b] = await sql<{ data: Buffer; created_at: Date }[]>`select data, created_at from backups where id=${Number(id)}`;
  if (!b) return new NextResponse("Not found", { status: 404 });
  const day = new Date(b.created_at.getTime() + 5.5 * 3600000).toISOString().slice(0, 10);
  return new NextResponse(new Uint8Array(b.data), { headers: { "Content-Type": "application/gzip", "Content-Disposition": `attachment; filename="ss-tradings-backup-${day}-${id}.json.gz"`, "Cache-Control": "no-store" } });
}
