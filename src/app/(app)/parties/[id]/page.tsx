import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { dmy, inr, KIND_LABEL } from "@/lib/format";
import { remindText, waLink } from "@/lib/whatsapp";
import { getShop } from "@/lib/shop";
import ReminderLink from "@/components/ReminderLink";
import DuesActions from "@/components/DuesActions";
import { Card, CardTitle, Chip, LinkBtn, Notice, Table, td, th } from "@/components/ui";

type L = { txn_id: number; txn_date: string; kind: string; number: string | null; note: string | null; effect: number };

export default async function PartyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const s = await requireSession();
  const { id } = await params;
  const sp = await searchParams;
  const pid = Number(id);
  type P = { id: number; name: string; phone: string | null; address: string | null; credit_limit: number | null; note: string | null };
  // One database trip for the party, the balance and the statement (the newest 300 entries show here).
  const [[row], shop] = await Promise.all([
    sql<{ p: P | null; balance: number; n: number; ledger: (L & { run: number })[] }[]>`
      select (select row_to_json(x) from (select id, name, nullif(phone,'') phone, address, credit_limit, note from parties where id=${pid}) x) p,
        (select coalesce(sum(effect),0) from v_ledger where party_id=${pid}) balance,
        (select count(*) from v_ledger where party_id=${pid}) n,
        coalesce((select json_agg(r order by r.txn_date desc, r.txn_id desc) from (
          select txn_id, txn_date, kind::text kind, number, note, effect,
            round(sum(effect) over (order by txn_date, txn_id), 2) run
          from v_ledger where party_id=${pid} order by txn_date desc, txn_id desc limit 300) r), '[]'::json) ledger`,
    getShop(),
  ]);
  const p = row.p;
  if (!p) notFound();
  const rows = row.ledger;
  const balance = Math.round(row.balance * 100) / 100;
  const wa = p.phone && balance > 0.5 ? waLink(p.phone, remindText(shop.name ?? "S.S Tradings", p.name, balance)) : null;
  const href = (r: L) => (r.kind === "sale" ? `/sales/${r.txn_id}` : r.kind === "purchase" && s.role === "owner" ? `/purchases/${r.txn_id}` : null);

  return (
    <div className="flex flex-col gap-5">
      {sp.saved ? <Notice tone="ok">Payment saved.</Notice> : null}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/parties" className="text-[13px] font-semibold">Back to parties</Link>
          <h1 className="mt-1 text-[28px] font-bold tracking-tight">{p.name}</h1>
          <div className="text-muted">{p.phone ?? "No phone number"}{p.address ? ` · ${p.address}` : ""}</div>
        </div>
        <div className="flex flex-wrap gap-2">
          <LinkBtn href={`/sales/new?party=${pid}`}>New sale</LinkBtn>
          <LinkBtn href={`/payments/new?dir=in&party=${pid}`} variant="outline">Payment received</LinkBtn>
          {s.role === "owner" ? <LinkBtn href={`/payments/new?dir=out&party=${pid}`} variant="outline">Payment made</LinkBtn> : null}
          <LinkBtn href={`/statement/${pid}`} variant="ghost" target="_blank">Statement</LinkBtn>
          <LinkBtn href={`/parties/${pid}/edit`} variant="ghost">Edit</LinkBtn>
        </div>
      </div>
      <div className="flex flex-wrap gap-4">
        <div className="min-w-[240px] flex-[1_1_240px] rounded-[14px] border border-line bg-white p-5">
          <div className="text-[13px] font-semibold text-muted">{balance > 0.5 ? "Owes you" : balance < -0.5 ? "You owe" : "Balance"}</div>
          <div className={`tnum text-[30px] font-bold tracking-tight ${balance > 0.5 ? "text-danger" : ""}`}>{inr(Math.abs(balance))}</div>
          {p.credit_limit && balance > p.credit_limit ? <Chip tone="due">Over credit limit {inr(p.credit_limit)}</Chip> : null}
        </div>
        {balance > 0.5 ? <div className="card-shadow flex min-w-[260px] flex-[2_1_360px] flex-col justify-center gap-3 rounded-[18px] border border-line bg-white p-5"><div className="text-[13px] font-semibold text-muted">What they owe: every unpaid bill and the total</div><DuesActions partyId={pid} />{wa ? <div><ReminderLink href={wa} partyId={pid} amount={balance} /></div> : null}</div> : null}
      </div>
      <Card pad={false}>
        <div className="p-5 pb-2"><CardTitle right={<span className="text-[13px] text-muted">{row.n > rows.length ? `Latest ${rows.length} of ${row.n} entries` : `${rows.length} entries`}</span>}>Account statement</CardTitle></div>
        <Table min={620}>
          <thead><tr><th className={th}>Date</th><th className={th}>Entry</th><th className={`${th} text-right`}>Owes more</th><th className={`${th} text-right`}>Paid or credited</th><th className={`${th} text-right`}>Balance</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.txn_id}>
                <td className={`${td} whitespace-nowrap`}>{dmy(r.txn_date)}</td>
                <td className={td}>{href(r) ? <Link href={href(r)!} className="font-medium no-underline">{KIND_LABEL[r.kind]} {r.number}</Link> : <span className="font-medium">{KIND_LABEL[r.kind]} {r.number}</span>}{r.note ? <div className="text-[13px] text-muted">{r.note}</div> : null}</td>
                <td className={`${td} tnum text-right`}>{r.effect > 0 ? inr(r.effect) : ""}</td>
                <td className={`${td} tnum text-right`}>{r.effect < 0 ? inr(-r.effect) : ""}</td>
                <td className={`${td} tnum text-right font-semibold`}>{inr(r.run)}</td>
              </tr>
            ))}
            {rows.length === 0 ? <tr><td className={`${td} text-muted`} colSpan={5}>No entries yet.</td></tr> : null}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
