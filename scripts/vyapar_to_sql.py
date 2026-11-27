#!/usr/bin/env python3
"""Convert a Vyapar backup (.vyb / .vyp) into SQL for the SS Tradings ERP schema.

Usage:
    python3 -I scripts/vyapar_to_sql.py BACKUP.vyb OUT_DIR [--max-bytes 1500000]

Writes numbered .sql chunks into OUT_DIR (apply them in order) plus a reconcile
file that compares the new database with the balances and stock Vyapar itself
stored. OUT_DIR must NOT be inside the git repository: it holds customer data.

Mapping decisions (all verified against the real backup):
  * Party balance = sale balance - purchase balance - (payment in + discount)
    + (payment out + discount) - sale return + purchase return + opening balances.
    This reproduces Vyapar's stored balance for every party to the paisa.
  * Stock = opening + added - reduced + purchases + sale returns - sales
    - purchase returns. Reproduces Vyapar's stored stock for every item.
  * Vyapar transaction type 65 (one stray test entry, no ledger effect) is skipped.
"""
import os
import re
import sqlite3
import sys
import tempfile
import zipfile

KIND = {1: "sale", 2: "purchase", 3: "payment_in", 4: "payment_out", 5: "opening_balance",
        7: "expense", 21: "sale_return", 23: "purchase_return", 27: "estimate", 28: "purchase_order"}
MODE = {1: "cash", 2: "cheque", 3: "upi"}
ADJ = {10: ("opening", 1), 11: ("add", 1), 12: ("reduce", -1)}


def sql(v):
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return repr(round(v, 4)) if isinstance(v, float) else str(v)
    return "'" + str(v).replace("'", "''") + "'"


def clean_name(s):
    s = re.sub(r"\s+", " ", (s or "").strip())
    if s.count("(") > s.count(")"):
        s += ")"
    return s


def clean_phone(s):
    digits = re.sub(r"\D", "", s or "")
    return digits[-10:] if len(digits) >= 10 else (digits or None)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) != 2:
        sys.exit(__doc__)
    src, out = args
    max_bytes = 1_500_000
    if "--max-bytes" in sys.argv:
        max_bytes = int(sys.argv[sys.argv.index("--max-bytes") + 1])
    repo = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    if os.path.abspath(out).startswith(repo):
        sys.exit("Refusing to write customer data inside the git repository.")
    os.makedirs(out, exist_ok=True)

    work = tempfile.mkdtemp()
    if zipfile.is_zipfile(src):
        with zipfile.ZipFile(src) as z:
            name = next(n for n in z.namelist() if n.endswith(".vyp"))
            z.extract(name, work)
            src = os.path.join(work, name)
    db = sqlite3.connect(f"file:{src}?mode=ro", uri=True)
    q = lambda s: db.execute(s).fetchall()

    chunks, cur, size = [], [], 0

    def emit(stmt):
        nonlocal cur, size
        if size + len(stmt) > max_bytes and cur:
            chunks.append("\n".join(cur))
            cur, size = [], 0
        cur.append(stmt)
        size += len(stmt) + 1

    def insert(table, cols, rows, batch=400, identity=True):
        head = f"INSERT INTO {table} ({', '.join(cols)}) " + ("OVERRIDING SYSTEM VALUE " if identity else "") + "VALUES\n"
        for i in range(0, len(rows), batch):
            part = rows[i:i + batch]
            emit(head + ",\n".join("(" + ", ".join(sql(v) for v in r) + ")" for r in part) + ";")

    def reset_seq(table):
        emit(f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), COALESCE((SELECT max(id) FROM {table}), 0) + 1, false);")

    users = {r[0]: r[1] for r in q("select user_id, user_name from urp_users")}
    units = {r[0]: r[1] for r in q("select unit_id, unit_short_name from kb_item_units")}
    groups = {r[0]: r[1] for r in q("select party_group_id, party_group_name from kb_party_groups")}

    # item categories
    cats = q("select item_category_id, item_category_name from kb_item_categories")
    insert("item_categories", ["id", "name"], [(i, clean_name(n)) for i, n in cats])
    reset_seq("item_categories")

    # parties (name_type 1) and expense categories (name_type 2)
    parties = []
    for r in q("""select name_id, full_name, phone_number, email, address, name_shipping_address,
                  name_gstin_number, name_state, name_group_id, credit_limit, credit_limit_enabled,
                  name_is_active, date_created from kb_names where name_type=1 order by name_id"""):
        nid, name, phone, email, addr, ship, gst, state, grp, cl, cle, active, created = r
        g = groups.get(grp)
        parties.append((nid, nid, clean_name(name) or f"Party {nid}", clean_phone(phone), (email or None),
                        (addr or None), (ship or None), (gst or None), (state or None),
                        None if g in (None, "General") else clean_name(g),
                        cl if cle else None, 0 if active == 0 else 1, created))
    parties = [p[:11] + (bool(p[11]), p[12]) for p in parties]
    insert("parties", ["id", "legacy_id", "name", "phone", "email", "address", "shipping_address", "gstin",
                       "state", "group_name", "credit_limit", "active", "created_at"], parties)
    reset_seq("parties")

    ecats = q("select name_id, full_name from kb_names where name_type=2 order by name_id")
    insert("expense_categories", ["id", "legacy_id", "name"], [(i, i, clean_name(n)) for i, n in ecats])
    reset_seq("expense_categories")

    # items
    items = []
    for r in q("""select item_id, item_name, item_code, category_id, base_unit_id, item_sale_unit_price,
                  item_purchase_unit_price, item_min_stock_quantity, item_type, item_is_active,
                  item_description, item_date_created from kb_items order by item_id"""):
        iid, name, code, cat, unit, sp, pp, mn, typ, active, desc, created = r
        items.append((iid, iid, clean_name(name) or f"Item {iid}", code or None,
                      cat if cat in {c[0] for c in cats} else None, units.get(unit) or "Pcs",
                      sp or 0, pp or 0, mn or 0, "service" if typ == 2 else "product",
                      active != 0, desc or None, created))
    insert("items", ["id", "legacy_id", "name", "code", "category_id", "unit", "sale_price", "purchase_price",
                     "min_stock", "item_type", "active", "note", "created_at"], items)
    reset_seq("items")

    item_ids = {i[0] for i in items}
    party_ids = {p[0] for p in parties}
    rates = {}
    for _, item, party, sp, pp in q("select * from kb_party_item_rate"):
        if item in item_ids and party in party_ids:
            rates[(party, item)] = (party, item, sp or None, pp or None)
    insert("party_item_rates", ["party_id", "item_id", "sale_rate", "purchase_rate"], list(rates.values()), identity=False)

    # transactions
    txns, skipped = [], []
    for r in q("""select txn_id, txn_type, txn_ref_number_char, txn_date, txn_name_id, txn_category_id,
                  txn_cash_amount, txn_balance_amount, txn_discount_amount, txn_ac1_amount, ac1_name,
                  txn_round_off_amount, txn_description, txn_status, created_by, txn_date_created
                  from kb_transactions order by txn_id"""):
        tid, typ, ref, date, party, cat, cash, bal, disc, ac1, ac1n, rnd, desc, status, by, created = r
        kind = KIND.get(typ)
        if not kind:
            skipped.append((tid, typ))
            continue
        cash, bal, disc = cash or 0, bal or 0, disc or 0
        if kind in ("payment_in", "payment_out", "expense"):
            total, paid, balance = cash, cash, 0
        elif kind == "opening_balance":
            total, paid, balance = bal, 0, bal
        else:
            total, paid, balance = cash + bal, cash, bal
        st = "active"
        if kind in ("purchase_order", "estimate"):
            st = "closed" if status == 4 else "open"
        txns.append((tid, tid, kind, (ref or None), (date or "")[:10], party if party in party_ids else None,
                     cat if kind == "expense" and cat in {e[0] for e in ecats} else None,
                     total, paid, balance, disc if kind in ("payment_in", "payment_out") else 0,
                     ac1 or 0, ac1n if ac1 else None, rnd or 0, desc or None, st, users.get(by), created))
    insert("transactions", ["id", "legacy_id", "kind", "number", "txn_date", "party_id", "category_id", "total", "paid",
                            "balance", "discount", "extra_charge", "extra_name", "round_off", "note", "status",
                            "created_by", "created_at"], txns)
    reset_seq("transactions")
    kept = {t[0] for t in txns}

    lines, pos = [], {}
    for r in q("""select lineitem_id, lineitem_txn_id, item_id, quantity, lineitem_free_quantity, lineitem_unit_id,
                  priceperunit, lineitem_discount_amount, total_amount, lineitem_description
                  from kb_lineitems order by lineitem_txn_id, lineitem_id"""):
        lid, tid, iid, qty, free, unit, rate, disc, amt, desc = r
        if tid in kept and iid in item_ids:
            pos[tid] = pos.get(tid, -1) + 1
            lines.append((tid, pos[tid], iid, qty or 0, free or 0,
                          units.get(unit), rate or 0, disc or 0, amt or 0, desc or None))
    insert("txn_lines", ["txn_id", "position", "item_id", "qty", "free_qty", "unit", "rate", "discount", "amount", "note"],
           lines, identity=False)

    pays = [(tid, MODE[pid], amt) for tid, pid, amt in
            q("select txn_id, payment_id, amount from txn_payment_mapping where amount<>0") if tid in kept and pid in MODE]
    insert("txn_payments", ["txn_id", "mode", "amount"], pays, identity=False)

    adjs = []
    for aid, iid, typ, qty, date, desc, cost in q("""select item_adj_id, item_adj_item_id, item_adj_type, item_adj_quantity,
            item_adj_date, item_adj_description, item_adj_atprice from kb_item_adjustments"""):
        if typ in ADJ and iid in item_ids:
            kind, sign = ADJ[typ]
            adjs.append((aid, aid, iid, (date or "")[:10], sign * (qty or 0), kind, cost if cost and cost > 0 else None, desc or None))
    insert("stock_adjustments", ["id", "legacy_id", "item_id", "adj_date", "qty", "kind", "unit_cost", "note"], adjs)
    reset_seq("stock_adjustments")

    cash_adj = [(d[:10], (a or 0) * (1 if t == 19 else -1), n or None) for _, t, a, d, n in
                q("select * from kb_cash_adjustments") if t in (19, 20)]
    insert("cash_adjustments", ["adj_date", "amount", "note"], cash_adj, identity=False)

    # Numbering continues from the most recent bill. (Not the highest number: the shop restarted
    # its invoice series in 2026, so an old 5083 sits above today's 1510.)
    def next_after(kind):
        nums = [int(t[3]) for t in txns if t[2] == kind and t[3] and t[3].isdigit()]
        return (nums[-1] + 1) if nums else 1
    counters = [("sale", "", next_after("sale")), ("purchase", "P-", 1), ("payment_in", "R-", 1),
                ("payment_out", "V-", 1), ("sale_return", "", next_after("sale_return")),
                ("purchase_return", "PR-", 1), ("purchase_order", "", next_after("purchase_order")),
                ("estimate", "", next_after("estimate")), ("expense", "E-", 1), ("opening_balance", "", 1)]
    insert("doc_counters", ["kind", "prefix", "next_no"], counters, identity=False)

    firm = q("select firm_name, firm_phone, firm_address from kb_firms limit 1")
    fname, fphone, faddr = firm[0] if firm else ("S.S TRADINGS", "", "")
    shop = {"name": fname, "tagline": "Rice and jaggery", "phone": fphone or "", "address": faddr or "",
            "footer": "Thank you. Visit again."}
    emit("INSERT INTO app_settings (key, value) VALUES ('shop', " + sql(__import__("json").dumps(shop)) + "::jsonb) "
         "ON CONFLICT (key) DO NOTHING;")

    if cur:
        chunks.append("\n".join(cur))
    for f in os.listdir(out):
        if f.endswith(".sql"):
            os.remove(os.path.join(out, f))
    for i, c in enumerate(chunks, 1):
        with open(os.path.join(out, f"{i:03d}_data.sql"), "w") as fh:
            fh.write(c + "\n")

    # reconciliation: what Vyapar itself stored, to compare against the new views
    rec = ["CREATE SCHEMA IF NOT EXISTS vyapar_check;",
           "DROP TABLE IF EXISTS vyapar_check.party_balance, vyapar_check.item_stock;",
           "CREATE TABLE vyapar_check.party_balance (party_id bigint, amount numeric);",
           "CREATE TABLE vyapar_check.item_stock (item_id bigint, qty numeric);"]
    rec.append("INSERT INTO vyapar_check.party_balance VALUES " +
               ",".join(f"({n},{a})" for n, a in q("select name_id, amount from kb_names where name_type=1")) + ";")
    rec.append("INSERT INTO vyapar_check.item_stock VALUES " +
               ",".join(f"({i},{a})" for i, a in q("select item_id, item_stock_quantity from kb_items")) + ";")
    rec.append("""SELECT 'parties' AS check, count(*) AS total,
  count(*) FILTER (WHERE abs(b.balance - v.amount) > 0.51) AS mismatches
FROM vyapar_check.party_balance v JOIN v_party_balance b ON b.party_id = v.party_id
UNION ALL
SELECT 'items', count(*), count(*) FILTER (WHERE abs(s.stock - v.qty) > 0.01)
FROM vyapar_check.item_stock v JOIN v_item_stock s ON s.item_id = v.item_id;""")
    with open(os.path.join(out, "999_reconcile.sql"), "w") as fh:
        fh.write("\n".join(rec) + "\n")

    print(f"parties={len(parties)} expense_categories={len(ecats)} items={len(items)} rates={len(rates)} "
          f"transactions={len(txns)} lines={len(lines)} payments={len(pays)} stock_adjustments={len(adjs)} "
          f"cash_adjustments={len(cash_adj)} skipped={skipped} chunks={len(chunks)}")


if __name__ == "__main__":
    main()
