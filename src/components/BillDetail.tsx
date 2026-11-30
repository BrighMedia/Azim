import Link from "next/link";
import { notFound } from "next/navigation";
import { Receipt80 } from "./ReceiptView";
import PrintActions from "./PrintActions";
import CancelButton from "./CancelButton";
import { Card, CardTitle, Chip, LinkBtn, Notice, Table, td, th } from "./ui";
import { loadReceipt, loadTxn } from "@/lib/billdata";
import type { Session } from "@/lib/auth";
import { dmy, inr, inr2, KIND_LABEL, num } from "@/lib/format";
import { saleStatus } from "@/lib/billing";

export default async function BillDetail({ id, kinds, base, session, print }: { id: number; kinds: string[]; base: string; session: Session; print: boolean }) {
  const t = await loadTxn(id);
  if (!t || !kinds.includes(t.kind)) notFound();
  const r = await loadReceipt(t);
  const cancelled = t.status === "cancelled";
  const phone = t.phone ? `91${t.phone.replace(/\D/g, "").slice(-10)}` : null;
  const text = `${r.shop.name}\n${r.title} ${r.number}, ${dmy(r.date)}\nTotal ${inr(t.total)}${t.paid ? `, received ${inr(t.paid)}` : ""}${t.balance > 0 ? `, balance ${inr(t.balance)}` : ""}\n${r.shop.footer ?? "Thank you."}`;
  const st = saleStatus(t.kind === "sale" ? t.due : t.balance, t.paid, t.balance);
  const status = cancelled ? <Chip tone="due">Cancelled</Chip> : <Chip tone={st.tone}>{st.label}</Chip>;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={base} className="text-[13px] font-semibold">Back to {base.slice(1)}</Link>
          <h1 className="mt-1 text-[28px] font-bold tracking-tight">{KIND_LABEL[t.kind]} {t.number} <span className="align-middle">{status}</span></h1>
          <div className="text-muted">{dmy(t.txn_date)} · {t.party ? <Link href={`/parties/${t.party_id}`}>{t.party}</Link> : "Cash sale"} · entered by {t.created_by ?? "unknown"}</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!cancelled ? <LinkBtn href={`${base}/${id}/edit`} variant="ghost">Edit</LinkBtn> : null}
          {phone ? <a href={`https://wa.me/${phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-xl border border-brand bg-white px-5 font-semibold text-brand no-underline">Send on WhatsApp</a> : t.party_id ? <LinkBtn href={`/parties/${t.party_id}/edit`} variant="ghost">Add phone for WhatsApp</LinkBtn> : null}
          {!cancelled && session.role === "owner" ? <CancelButton id={id} /> : null}
        </div>
      </div>
      {cancelled ? <Notice tone="danger">This bill is cancelled. It no longer counts in stock or in the party&apos;s balance.</Notice> : <PrintActions id={id} receipt={r} auto={print} />}

      <div className="flex flex-wrap items-start gap-5">
        <Card className="min-w-0 flex-[2_1_520px]" pad={false}>
          <div className="p-5 pb-2"><CardTitle>Items</CardTitle></div>
          <Table min={520}>
            <thead><tr><th className={th}>#</th><th className={th}>Item</th><th className={`${th} text-right`}>Qty</th><th className={th}>Unit</th><th className={`${th} text-right`}>Rate</th><th className={`${th} text-right`}>Amount</th></tr></thead>
            <tbody>
              {r.lines.map((l, i) => (
                <tr key={i}><td className={td}>{i + 1}</td><td className={`${td} font-semibold`}>{l.name}</td><td className={`${td} tnum text-right`}>{num(l.qty)}</td><td className={td}>{l.unit}</td><td className={`${td} tnum text-right`}>{inr2(l.rate)}</td><td className={`${td} tnum text-right font-semibold`}>{inr2(l.amount)}</td></tr>
              ))}
            </tbody>
          </Table>
          <div className="ml-auto flex w-full max-w-[360px] flex-col gap-1.5 p-5">
            <div className="flex justify-between text-[#4F4B43]"><span>Subtotal</span><span className="tnum">{inr2(r.subtotal)}</span></div>
            {r.extraCharge ? <div className="flex justify-between text-[#4F4B43]"><span>{r.extraName}</span><span className="tnum">{inr2(r.extraCharge)}</span></div> : null}
            {r.roundOff ? <div className="flex justify-between text-[#4F4B43]"><span>Round off</span><span className="tnum">{inr2(r.roundOff)}</span></div> : null}
            <div className="flex items-baseline justify-between border-t border-[#EEEBE3] pt-2"><span className="font-semibold">Total</span><span className="tnum text-[24px] font-bold">{inr(r.total)}</span></div>
            {r.paid > 0 ? <div className="flex justify-between text-[#4F4B43]"><span>Received ({r.mode})</span><span className="tnum">{inr(r.paid)}</span></div> : null}
            {r.balance > 0 ? <div className="flex justify-between text-[#4F4B43]"><span>Put on account when billed</span><span className="tnum">{inr(r.balance)}</span></div> : null}
            {t.kind === "sale" && t.due > 0.5 ? <div className="flex justify-between font-semibold text-danger"><span>Still unpaid</span><span className="tnum">{inr(t.due)}</span></div> : null}
            {t.note ? <div className="mt-2 text-[13px] text-muted">Note: {t.note}</div> : null}
          </div>
        </Card>
        <Card className="min-w-0 flex-[1_1_340px]">
          <CardTitle>Receipt preview</CardTitle>
          <div className="rounded-xl bg-[#EDE9DF] px-2.5 py-5"><div className="shadow-[0_6px_18px_rgba(27,26,23,0.14)]"><Receipt80 r={r} /></div></div>
        </Card>
      </div>
    </div>
  );
}
