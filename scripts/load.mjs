#!/usr/bin/env node
// Loads the SQL chunks written by vyapar_to_sql.py into the database, all or nothing,
// then checks party balances and item stock against what Vyapar itself stored.
//
//   DB_PASSWORD='your password' node scripts/load.mjs /path/to/seed --ref PROJECT_REF --region ap-northeast-2
//   (or DATABASE_URL='postgres://...' node scripts/load.mjs /path/to/seed)
//
// With --ref and --region it finds the Supabase pooler address by itself and takes the
// password from DB_PASSWORD, so nothing has to be URL-encoded.
// Refuses to run if the database already has parties, so it cannot double-load.
import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const dir = args.find((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--")));
const ref = flag("ref");
const region = flag("region");
const pw = process.env.DB_PASSWORD?.trim();  // a stray space around the password is a typo, never part of it

function candidates() {
  if (process.env.DATABASE_URL) return [{ url: process.env.DATABASE_URL }];
  if (process.env.DB_HOST && pw) {
    return [{ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 6543), username: process.env.DB_USER || "postgres", password: pw, database: process.env.DB_NAME || "postgres" }];
  }
  if (ref && region && pw) {
    return [
      ...["aws-1", "aws-0"].flatMap((p) => [6543, 5432].map((port) => ({ host: `${p}-${region}.pooler.supabase.com`, port, username: `postgres.${ref}`, password: pw, database: "postgres" }))),
      // Direct connection: works only on networks with IPv6.
      { host: `db.${ref}.supabase.co`, port: 5432, username: "postgres", password: pw, database: "postgres" },
    ];
  }
  return [];
}
const cands = candidates();
if (!dir || !cands.length) {
  console.error("Usage: DB_PASSWORD='...' node scripts/load.mjs /path/to/seed --ref PROJECT_REF --region ap-northeast-2");
  process.exit(1);
}
const files = fs.readdirSync(dir).filter((f) => /^\d{3}_data\.sql$/.test(f)).sort();
if (!files.length) {
  console.error(`No *_data.sql files in ${dir}. Run scripts/vyapar_to_sql.py first.`);
  process.exit(1);
}

const base = { max: 1, prepare: false, onnotice: () => {}, connect_timeout: 20 };
let sql;
let lastErr;
for (const c of cands) {
  const attempt = c.url ? postgres(c.url, base) : postgres({ ...base, ...c });
  try {
    await attempt`select 1`;
    sql = attempt;
    if (c.host) console.log(`Connected to ${c.host}:${c.port}`);
    break;
  } catch (e) {
    lastErr = e;
    console.log(`  tried ${c.host ?? "DATABASE_URL"}${c.port ? ":" + c.port : ""} -> ${e instanceof Error ? e.message : e}`);
    await attempt.end({ timeout: 2 }).catch(() => {});
  }
}
if (!sql) {
  console.error("Could not connect:", lastErr instanceof Error ? lastErr.message : lastErr);
  console.error("None of the addresses worked. Copy the host from Supabase > Connect > Transaction pooler and run with DB_HOST=that-host (see README).");
  process.exit(1);
}
try {
  const [{ n }] = await sql`select count(*)::int n from parties`;
  if (n > 0) {
    console.error(`The database already has ${n} parties. Nothing was loaded.`);
    process.exit(1);
  }
  console.log(`Loading ${files.length} chunks...`);
  await sql.begin(async (tx) => {
    for (const f of files) {
      process.stdout.write(`  ${f} ... `);
      await tx.unsafe(fs.readFileSync(path.join(dir, f), "utf8"));
      console.log("ok");
    }
  });

  const rec = fs.readFileSync(path.join(dir, "999_reconcile.sql"), "utf8");
  const head = rec.slice(0, rec.lastIndexOf("SELECT 'parties'"));
  const check = rec.slice(rec.lastIndexOf("SELECT 'parties'"));
  await sql.unsafe(head);
  const rows = await sql.unsafe(check);
  console.log("\nReconciliation against Vyapar's own figures:");
  let bad = 0;
  for (const r of rows) {
    console.log(`  ${r.check}: ${r.total} checked, ${r.mismatches} mismatches`);
    bad += Number(r.mismatches);
  }
  await sql`drop schema if exists vyapar_check cascade`;
  const [c] = await sql`select (select count(*) from parties)::int parties, (select count(*) from items)::int items,
                               (select count(*) from transactions)::int transactions`;
  console.log(`\nLoaded ${c.parties} parties, ${c.items} items, ${c.transactions} transactions.`);
  console.log(bad === 0 ? "ALL MATCH." : "WARNING: mismatches found, do not go live.");
  process.exit(bad === 0 ? 0 : 2);
} catch (e) {
  console.error("\nFAILED, nothing was changed:", e instanceof Error ? e.message : e);
  process.exit(1);
} finally {
  await sql.end({ timeout: 5 });
}
