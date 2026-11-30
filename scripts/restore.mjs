#!/usr/bin/env node
// Restores a backup made from Settings > Download backup into an EMPTY database
// (after supabase/migrations have been applied).
//
//   DB_PASSWORD='...' node scripts/restore.mjs backup.json.gz --ref PROJECT_REF --region ap-northeast-2
//   (or DATABASE_URL='postgres://...' node scripts/restore.mjs backup.json.gz)
import fs from "node:fs";
import zlib from "node:zlib";
import postgres from "postgres";

const args = process.argv.slice(2);
const file = args.find((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--")));
const flag = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const pw = process.env.DB_PASSWORD?.trim();
const base = { max: 1, prepare: false, onnotice: () => {}, connect_timeout: 20 };
const opts = process.env.DATABASE_URL ? null : process.env.DB_HOST
  ? { host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 6543), username: process.env.DB_USER || "postgres", password: pw, database: process.env.DB_NAME || "postgres" }
  : flag("ref") && flag("region") && pw
    ? { host: `aws-1-${flag("region")}.pooler.supabase.com`, port: 6543, username: `postgres.${flag("ref")}`, password: pw, database: "postgres" }
    : null;
if (!file || (!process.env.DATABASE_URL && !opts)) {
  console.error("Usage: DB_PASSWORD='...' node scripts/restore.mjs backup.json.gz --ref PROJECT_REF --region ap-northeast-2");
  process.exit(1);
}
const data = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString("utf8"));
const sql = process.env.DATABASE_URL ? postgres(process.env.DATABASE_URL, base) : postgres({ ...base, ...opts });
try {
  const [{ n }] = await sql`select count(*)::int n from parties`;
  if (n > 0) { console.error(`The database already has ${n} parties. Nothing was restored.`); process.exit(1); }
  await sql.begin(async (tx) => {
    for (const [table, rows] of Object.entries(data.tables)) {
      if (!rows.length) continue;
      await tx.unsafe(`insert into public.${table} overriding system value select * from jsonb_populate_recordset(null::public.${table}, $1::text::jsonb)`, [JSON.stringify(rows)]);
      console.log(`  ${table}: ${rows.length} rows`);
    }
    const seqs = await tx`select s.relname seq, t.relname tbl from pg_class s join pg_depend d on d.objid = s.oid join pg_class t on t.oid = d.refobjid
                          where s.relkind = 'S' and t.relnamespace = 'public'::regnamespace`;
    for (const q of seqs) await tx.unsafe(`select setval('public.${q.seq}', coalesce((select max(id) from public.${q.tbl}), 0) + 1, false)`);
  });
  console.log("\nRestored.");
} catch (e) {
  console.error("FAILED, nothing was changed:", e instanceof Error ? e.message : e);
  process.exit(1);
} finally {
  await sql.end({ timeout: 5 });
}
