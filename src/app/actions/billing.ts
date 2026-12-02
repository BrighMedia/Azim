"use server";
import { revalidatePath } from "next/cache";
import { audit, sql } from "@/lib/db";
import { requireOwner, requireSession } from "@/lib/auth";
import { computeTotals, unitFactor, type BillInput } from "@/lib/billing";
import { r2 } from "@/lib/format";

type Result = { ok: true; id: number } | { ok: false; error: string };

/** Create or update an invoice, purchase bill, order or return in one database transaction. */
export async function saveBill(input: BillInput): Promise<Result> {
  const s = await requireSession();
  if (!["sale", "sale_return"].includes(input.kind) && s.role !== "owner") return { ok: false, error: "Only the owner can record purchases." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { ok: false, error: "Choose a valid date." };

  const lines = input.lines.filter((l) => l.itemId && l.qty > 0);
  if (!lines.length) return { ok: false, error: "Add at least one item with a quantity." };
  if (lines.some((l) => !(l.rate >= 0))) return { ok: false, error: "Every item needs a rate." };

  const extra = Math.max(0, r2(input.extraCharge || 0));
  const { total, roundOff } = computeTotals(lines, extra);
  const isOrder = input.kind === "purchase_order";
  const paid = isOrder ? 0 : Math.min(Math.max(r2(input.received || 0), 0), total);
  const balance = r2(total - paid);
  if (!input.partyId && balance > 0) return { ok: false, error: "Pick a party when part of the bill is on account." };

  try {
    const id = await sql.begin(async (tx) => {
      let txnId = input.id ?? 0;
      if (txnId) {
        const [ex] = await tx<{ kind: string; status: string }[]>`select kind::text, status from transactions where id=${txnId} for update`;
        if (!ex || ex.kind !== input.kind) throw new Error("That bill no longer exists.");
        if (ex.status === "cancelled") throw new Error("A cancelled bill cannot be edited.");
        await tx`update transactions set txn_date=${input.date}, party_id=${input.partyId}, total=${total}, paid=${paid},
                 balance=${balance}, extra_charge=${extra}, extra_name=${extra ? input.extraName || "Extra" : null},
                 round_off=${roundOff}, note=${input.note || null}, updated_at=now() where id=${txnId}`;
        await tx`delete from txn_lines where txn_id=${txnId}`;
        await tx`delete from txn_payments where txn_id=${txnId}`;
      } else {
        // Estimates are numbered per month (2611-0001); everything else keeps its running number.
        const period = input.date.slice(2, 4) + input.date.slice(5, 7);
        const [{ n }] = input.kind === "sale"
          ? await tx<{ n: string }[]>`select next_period_number('sale'::txn_kind, ${period}) n`
          : await tx<{ n: string }[]>`select next_doc_number(${input.kind}::txn_kind) n`;
        const [row] = await tx<{ id: number }[]>`
          insert into transactions (kind, number, txn_date, party_id, total, paid, balance, extra_charge, extra_name, round_off, note, status, created_by)
          values (${input.kind}::txn_kind, ${n}, ${input.date}, ${input.partyId}, ${total}, ${paid}, ${balance}, ${extra},
                  ${extra ? input.extraName || "Extra" : null}, ${roundOff}, ${input.note || null}, ${isOrder ? "open" : "active"}, ${s.name})
          returning id`;
        txnId = row.id;
      }
      const ids = lines.map((l) => l.itemId);
      const units = await tx<{ id: number; unit: string; altUnit: string | null; altFactor: number | null }[]>`
        select id, unit, nullif(alt_unit,'') "altUnit", alt_factor "altFactor" from items where id in ${tx(ids)}`;
      const itemOf = new Map(units.map((u) => [u.id, u]));
      const rows = lines.map((l, i) => {
        const it = itemOf.get(l.itemId);
        const factor = it ? unitFactor(it, l.unit) : 1;
        return {
          txn_id: txnId, position: i, item_id: l.itemId, qty: l.qty, unit: factor !== 1 ? it!.altUnit! : it?.unit || "Pcs",
          rate: l.rate, amount: r2(l.qty * l.rate), factor,
        };
      });
      const baseRate = (l: (typeof lines)[number]) => { const it = itemOf.get(l.itemId); const f = it ? unitFactor(it, l.unit) : 1; return r2(l.rate / f); };
      await tx`insert into txn_lines ${tx(rows, "txn_id", "position", "item_id", "qty", "unit", "rate", "amount", "factor")}`;
      if (paid > 0) await tx`insert into txn_payments (txn_id, mode, amount) values (${txnId}, ${input.mode}, ${paid})`;

      // A purchase sets what each item now costs, which is what the profit report uses.
      if (input.kind === "purchase") {
        for (const l of lines) {
          if (!(l.rate > 0)) continue;
          const cost = baseRate(l);
          const [chg] = await tx<{ id: number }[]>`update items set purchase_price=${cost} where id=${l.itemId} and purchase_price is distinct from ${cost} returning id`;
          if (chg) await tx`insert into item_price_history (item_id, sale_price, purchase_price, changed_by, note)
                            select id, sale_price, purchase_price, ${s.name}, 'Cost from purchase' from items where id=${l.itemId}`;
        }
      }

      // Remember this party's rate so the next bill fills in automatically.
      if (input.partyId && (input.kind === "sale" || input.kind === "purchase")) {
        for (const l of lines) {
          if (input.kind === "sale") {
            await tx`insert into party_item_rates (party_id, item_id, sale_rate) values (${input.partyId}, ${l.itemId}, ${baseRate(l)})
                     on conflict (party_id, item_id) do update set sale_rate=excluded.sale_rate, updated_at=now()`;
          } else {
            await tx`insert into party_item_rates (party_id, item_id, purchase_rate) values (${input.partyId}, ${l.itemId}, ${baseRate(l)})
                     on conflict (party_id, item_id) do update set purchase_rate=excluded.purchase_rate, updated_at=now()`;
          }
        }
      }
      return txnId;
    });
    await audit(s.name, input.id ? "update" : "create", input.kind, id, { total, paid });
    revalidatePath("/", "layout");
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not save the bill." };
  }
}

export async function cancelTxn(id: number): Promise<{ ok: boolean }> {
  const s = await requireOwner();
  await sql`update transactions set status='cancelled', updated_at=now() where id=${id} and status<>'cancelled'`;
  await audit(s.name, "cancel", "transaction", id);
  revalidatePath("/", "layout");
  return { ok: true };
}
