import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { dmy, KIND_LABEL, plain2, todayIST } from "@/lib/format";
import { loadShop } from "@/lib/billdata";
import AutoPrint from "@/components/AutoPrint";

export const dynamic = "force-dynamic";

export default async function Statement({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ auto?: string }> }) {
  await requireSession();
  const { id } = await params;
  const sp = await searchParams;
  const [p] = await sql<{ id: number; name: string; phone: string | null }[]>`select id, name, phone from parties where id=${Number(id)}`;
  if (!p) notFound();
  const shop = await loadShop();
  const l = await sql<{ txn_date: string; kind: string; number: string | null; effect: number }[]>`
    select txn_date, kind::text kind, number, effect from v_ledger where party_id=${p.id} order by txn_date, txn_id`;
  let run = 0;
  const rows = l.map((r) => ({ ...r, run: (run = Math.round((run + r.effect) * 100) / 100) }));
  return (
    <div className="mx-auto max-w-[794px] bg-white p-10 text-[13px] text-ink">
      <style>{"@page{size:A4;margin:12mm}"}</style>
      <div className="no-print mb-4 text-right"><a href="?auto=1" className="rounded-xl bg-brand px-5 py-2.5 font-semibold text-white no-underline">Print statement</a></div>
      <div className="flex justify-between border-b-2 border-ink pb-3">
        <div><div className="text-[22px] font-bold">{shop.name.toUpperCase()}</div>{shop.phone ? <div>Phone: {shop.phone}</div> : null}</div>
        <div className="text-right"><div className="text-[18px] font-bold uppercase">Account statement</div><div>As of {dmy(todayIST())}</div></div>
      </div>
      <div className="mt-3 text-[15px]"><b>{p.name}</b>{p.phone ? ` · ${p.phone}` : ""}</div>
      <table className="mt-3 w-full border-collapse">
        <thead><tr className="border-b border-ink text-left text-[12px] uppercase"><th className="py-1.5">Date</th><th>Entry</th><th className="text-right">Owes more</th><th className="text-right">Paid</th><th className="text-right">Balance</th></tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={i} className="border-b border-[#ddd]"><td className="py-1.5">{dmy(r.txn_date)}</td><td>{KIND_LABEL[r.kind]} {r.number}</td><td className="text-right">{r.effect > 0 ? plain2(r.effect) : ""}</td><td className="text-right">{r.effect < 0 ? plain2(-r.effect) : ""}</td><td className="text-right font-semibold">{plain2(r.run)}</td></tr>
        ))}</tbody>
      </table>
      <div className="mt-4 text-right text-[16px] font-bold">{run > 0 ? "Balance due" : "Balance"}: ₹{plain2(Math.abs(run))}</div>
      {sp.auto === "1" ? <AutoPrint /> : null}
    </div>
  );
}
