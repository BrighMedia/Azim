#!/usr/bin/env node
// Loads the SQL chunks written by vyapar_to_sql.py into the database, all or nothing,
// then checks party balances and item stock against what Vyapar itself stored.
//
//   DATABASE_URL='postgres://...' node scripts/load.mjs /path/to/seed
//
// Refuses to run if the database already has parties, so it cannot double-load.
import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";

const dir = process.argv[2];
const url = process.env.DATABASE_URL;
if (!dir || !url) {
  console.error("Usage: DATABASE_URL=postgres://... node scripts/load.mjs /path/to/seed");
  process.exit(1);
}
const files = fs.readdirSync(dir).filter((f) => /^\d{3}_data\.sql$/.test(f)).sort();
if (!files.length) {
  console.error(`No *_data.sql files in ${dir}. Run scripts/vyapar_to_sql.py first.`);
  process.exit(1);
}

const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {}, connect_timeout: 20 });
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
