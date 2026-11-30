#!/usr/bin/env node
// Applies the update written by vyapar_delta.py, then checks the result against the figures Vyapar itself
// stored in the NEW backup. Everything runs in one transaction: if any check fails, nothing is changed.
//
//   DB_PASSWORD='...' node scripts/apply_delta.mjs ~/ss-delta --ref PROJECT_REF --region ap-northeast-2
//   (or DATABASE_URL='postgres://...' node scripts/apply_delta.mjs ~/ss-delta)
//
// The check ignores everything created in the ERP (rows with no Vyapar id), so entries made in the
// ERP never cause a false alarm and are never touched.
import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const dir = args.find((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--")));
const ref = flag("ref");
const region = flag("region");
const pw = process.env.DB_PASSWORD?.trim();

function candidates() {
  if (process.env.DATABASE_URL) return [{ url: process.env.DATABASE_URL }];
  if (process.env.DB_HOST && pw) {
    return [{ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 6543), username: process.env.DB_USER || "postgres", password: pw, database: process.env.DB_NAME || "postgres" }];
  }
  if (ref && region && pw) {
    return [
      ...["aws-1", "aws-0"].flatMap((p) => [6543, 5432].map((port) => ({ host: `${p}-${region}.pooler.supabase.com`, port, username: `postgres.${ref}`, password: pw, database: "postgres" }))),
      { host: `db.${ref}.supabase.co`, port: 5432, username: "postgres", password: pw, database: "postgres" },
    ];
  }
  return [];
}
const cands = candidates();
if (!dir || !cands.length || !fs.existsSync(path.join(dir, "delta.sql"))) {
  console.error("Usage: DB_PASSWORD='...' node scripts/apply_delta.mjs ~/ss-delta --ref PROJECT_REF --region ap-northeast-2");
  console.error("(first run: python3 -I scripts/vyapar_delta.py OLD.vyb NEW.vyb ~/ss-delta)");
  process.exit(1);
}

const base = { max: 1, prepare: false, onnotice: () => {}, connect_timeout: 20 };
let sql, lastErr;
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
  process.exit(1);
}

class CheckFailed extends Error {}
try {
  const delta = fs.readFileSync(path.join(dir, "delta.sql"), "utf8").split("\n").filter((l) => !/^\s*(begin|commit);\s*$/i.test(l)).join("\n");
  const expected = fs.readFileSync(path.join(dir, "expected.sql"), "utf8");
  const [before] = await sql`select count(*)::int total, count(*) filter (where legacy_id is null)::int made_in_erp, count(*) filter (where status='cancelled')::int cancelled from transactions`;

  await sql.begin(async (tx) => {
    await tx.unsafe(delta);
    await tx.unsafe(expected);
    const [p] = await tx`
      select count(*)::int total, count(*) filter (where abs(coalesce(b.bal, 0) - v.amount) > 0.51)::int bad
      from vcheck_party v join parties p on p.legacy_id = v.legacy_id
      left join (select l.party_id, sum(l.effect) bal from v_ledger l join transactions t on t.id = l.txn_id where t.legacy_id is not null group by l.party_id) b on b.party_id = p.id`;
    const [i] = await tx`
      select count(*)::int total, count(*) filter (where abs(coalesce(s.stock, 0) - v.qty) > 0.01)::int bad
      from vcheck_item v join items it on it.legacy_id = v.legacy_id
      left join (select m.item_id, sum(m.qty) stock from v_stock_movements m
                 left join transactions t on t.id = m.txn_id left join stock_adjustments a on a.id = m.adj_id
                 where (m.txn_id is not null and t.legacy_id is not null) or (m.adj_id is not null and a.legacy_id is not null)
                 group by m.item_id) s on s.item_id = it.id`;
    console.log(`\nCheck against the new Vyapar backup:\n  party balances: ${p.total} checked, ${p.bad} differ\n  item stock:     ${i.total} checked, ${i.bad} differ`);
    if (p.bad || i.bad) throw new CheckFailed("The result does not match Vyapar, so nothing was changed.");
  });

  const [after] = await sql`select count(*)::int total, count(*) filter (where legacy_id is null)::int made_in_erp, count(*) filter (where status='cancelled')::int cancelled from transactions`;
  console.log(`\nEntries: ${before.total} -> ${after.total} (${after.total - before.total} added). Made in the ERP, untouched: ${after.made_in_erp}. Cancelled: ${before.cancelled} -> ${after.cancelled}.`);
  console.log("UPDATED. Everything matches the new Vyapar backup.");
} catch (e) {
  console.error("\nNOT APPLIED, nothing was changed:", e instanceof Error ? e.message : e);
  process.exitCode = e instanceof CheckFailed ? 2 : 1;
} finally {
  await sql.end({ timeout: 5 });
}
