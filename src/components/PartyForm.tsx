import { saveParty } from "@/app/actions/parties";
import { Btn, Card, Field, inputCls } from "./ui";

export type PartyRow = { id?: number; name?: string; phone?: string | null; address?: string | null; shipping_address?: string | null; gstin?: string | null; state?: string | null; group_name?: string | null; credit_limit?: number | null; note?: string | null; active?: boolean };

export default function PartyForm({ p }: { p?: PartyRow }) {
  return (
    <form action={saveParty} className="flex max-w-[760px] flex-col gap-4">
      {p?.id ? <input type="hidden" name="id" value={p.id} /> : null}
      <Card className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2"><input name="name" required defaultValue={p?.name ?? ""} autoFocus className={`${inputCls} h-12 text-[16px] font-semibold`} /></Field>
        <Field label="Phone (10 digits, for WhatsApp)"><input name="phone" inputMode="tel" defaultValue={p?.phone ?? ""} className={inputCls} /></Field>
        <Field label="Group"><input name="group_name" defaultValue={p?.group_name ?? ""} className={inputCls} /></Field>
        <Field label="Address" className="sm:col-span-2"><input name="address" defaultValue={p?.address ?? ""} className={inputCls} /></Field>
        <Field label="Shipping address" className="sm:col-span-2"><input name="shipping_address" defaultValue={p?.shipping_address ?? ""} className={inputCls} /></Field>
        <Field label="GSTIN"><input name="gstin" defaultValue={p?.gstin ?? ""} className={inputCls} /></Field>
        <Field label="State"><input name="state" defaultValue={p?.state ?? ""} className={inputCls} /></Field>
        <Field label="Credit limit"><input name="credit_limit" inputMode="decimal" defaultValue={p?.credit_limit ?? ""} className={inputCls} /></Field>
        <Field label="Status"><select name="active" defaultValue={p?.active === false ? "off" : "on"} className={inputCls}><option value="on">Active</option><option value="off">Hidden from lists</option></select></Field>
        <Field label="Note" className="sm:col-span-2"><input name="note" defaultValue={p?.note ?? ""} className={inputCls} /></Field>
      </Card>
      <Btn type="submit" className="min-h-[52px] text-[16px]">Save party</Btn>
    </form>
  );
}
