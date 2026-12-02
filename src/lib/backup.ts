import { gzipSync } from "node:zlib";
import { sql } from "./db";
import { BACKUP_TABLES } from "./tables";

/** Every table as JSON, gzip-compressed. The same format scripts/restore.mjs reads. */
export async function buildBackup(): Promise<Buffer> {
  const rows = await Promise.all(BACKUP_TABLES.map((t) => sql.unsafe(`select * from public.${t}`)));
  const tables: Record<string, unknown[]> = {};
  BACKUP_TABLES.forEach((t, i) => (tables[t] = rows[i]));
  return gzipSync(JSON.stringify({ app: "ss-tradings-erp", exported_at: new Date().toISOString(), tables }));
}

/** Store a backup inside the database (30 newest are kept) and return its id and size. */
export async function storeBackup(kind: "auto" | "manual"): Promise<{ id: number; bytes: number }> {
  const gz = await buildBackup();
  const [row] = await sql<{ id: number }[]>`insert into backups (kind, bytes, data) values (${kind}, ${gz.length}, ${gz}) returning id`;
  await sql`delete from backups where id not in (select id from backups order by created_at desc limit 30)`;
  return { id: row.id, bytes: gz.length };
}
