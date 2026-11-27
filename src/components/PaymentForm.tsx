"use client";
import { useMemo, useState } from "react";
import Combo from "./Combo";
import { Btn, Card, Chip, inputCls, labelCls } from "./ui";
import { savePayment } from "@/app/actions/money";
import { inr } from "@/lib/format";

type P = { id: number; name: string; balance: number };

export default function PaymentForm({ dir, parties, today, preParty }: { dir: "in" | "out"; parties: P[]; today: string; preParty?: number }) {
  const first = parties.find((p) => p.id === preParty);
  const [pid, setPid] = useState<number | null>(first?.id ?? null);
  const [text, setText] = useState(first?.name ?? "");
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState("cash");
  const party = parties.find((p) => p.id === pid);
  const opts = useMemo(
    () => parties
      .filter((p) => (dir === "in" ? true : true))
      .map((p) => ({ id: p.id, label: p.name, hint: p.balance > 0.5 ? `Owes ${inr(p.balance)}` : p.balance < -0.5 ? `You owe ${inr(-p.balance)}` : undefined, tone: p.balance > 0.5 ? ("danger" as const) : undefined })),
    [parties, dir],
  );
  const due = party ? (dir === "in" ? party.balance : -party.balance) : 0;
  return (
    <form action={savePayment} className="flex max-w-[640px] flex-col gap-4">
      <input type="hidden" name="dir" value={dir} />
      <input type="hidden" name="party_id" value={pid ?? ""} />
      <input type="hidden" name="mode" value={mode} />
      <Card className="flex flex-col gap-4">
        <div>
          <span className={labelCls}>{dir === "in" ? "Received from" : "Paid to"}</span>
          <Combo big ariaLabel="Party" options={opts} value={text} onChange={(t) => { setText(t); setPid(null); }} onPick={(o) => { setPid(o.id); setText(o.label); }} autoFocus={!first} placeholder="Type a name" />
          {party ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {due > 0.5 ? <Chip tone="due">{dir === "in" ? "Owes you" : "You owe"} {inr(due)}</Chip> : <Chip>No balance</Chip>}
              {due > 0.5 ? <button type="button" onClick={() => setAmount(String(Math.round(due * 100) / 100))} className="cursor-pointer rounded-full border border-brand bg-white px-3 py-0.5 text-[13px] font-semibold text-brand">Fill full amount</button> : null}
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-3.5">
          <label className="w-[200px]"><span className={labelCls}>Amount</span><input name="amount" required inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputCls} h-12 text-right text-[18px] font-bold`} /></label>
          <label className="w-[160px]"><span className={labelCls}>Discount given</span><input name="discount" inputMode="decimal" placeholder="0" className={`${inputCls} h-12 text-right`} /></label>
          <label className="w-[170px]"><span className={labelCls}>Date</span><input name="date" type="date" defaultValue={today} className={`${inputCls} h-12`} /></label>
        </div>
        <div role="group" aria-label="Payment mode" className="flex w-fit gap-0.5 rounded-xl bg-[#EAE6DC] p-1">
          {["cash", "upi", "cheque"].map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`min-h-10 cursor-pointer rounded-[9px] border-0 px-[18px] capitalize ${mode === m ? "bg-brand font-semibold text-white" : "bg-transparent font-medium text-[#4F4B43]"}`}>{m === "upi" ? "UPI" : m}</button>
          ))}
        </div>
        <label><span className={labelCls}>Note</span><input name="note" className={inputCls} placeholder="Cheque number, reference" /></label>
      </Card>
      <Btn type="submit" disabled={!pid} className="min-h-[52px] text-[16px]">{dir === "in" ? "Save payment received" : "Save payment made"}</Btn>
    </form>
  );
}
