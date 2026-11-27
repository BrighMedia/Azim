import { saveItem } from "@/app/actions/items";
import { Btn, Card, Field, inputCls } from "./ui";

export type ItemRow = { id?: number; name?: string; code?: string | null; unit?: string; sale_price?: number; purchase_price?: number; min_stock?: number; item_type?: string; active?: boolean; note?: string | null };
const UNITS = ["Kg", "Bag", "Box", "Pcs", "Btl", "Ltr", "Qtl", "Ton", "Pac", "Nos"];

export default function ItemForm({ i }: { i?: ItemRow }) {
  return (
    <form action={saveItem} className="flex max-w-[720px] flex-col gap-4">
      {i?.id ? <input type="hidden" name="id" value={i.id} /> : null}
      <Card className="grid gap-4 sm:grid-cols-2">
        <Field label="Item name" className="sm:col-span-2"><input name="name" required autoFocus defaultValue={i?.name ?? ""} className={`${inputCls} h-12 text-[16px] font-semibold`} /></Field>
        <Field label="Unit"><select name="unit" defaultValue={i?.unit ?? "Kg"} className={inputCls}>{[...new Set([i?.unit, ...UNITS].filter(Boolean) as string[])].map((u) => <option key={u}>{u}</option>)}</select></Field>
        <Field label="Type"><select name="item_type" defaultValue={i?.item_type ?? "product"} className={inputCls}><option value="product">Goods (tracked in stock)</option><option value="service">Service</option></select></Field>
        <Field label="Sale rate"><input name="sale_price" inputMode="decimal" defaultValue={i?.sale_price ?? ""} className={`${inputCls} text-right`} /></Field>
        <Field label="Purchase rate"><input name="purchase_price" inputMode="decimal" defaultValue={i?.purchase_price ?? ""} className={`${inputCls} text-right`} /></Field>
        <Field label="Minimum stock (for alerts)"><input name="min_stock" inputMode="decimal" defaultValue={i?.min_stock ?? ""} className={`${inputCls} text-right`} /></Field>
        <Field label="Item code"><input name="code" defaultValue={i?.code ?? ""} className={inputCls} /></Field>
        {!i?.id ? <Field label="Opening stock today"><input name="opening" inputMode="decimal" className={`${inputCls} text-right`} /></Field> : <Field label="Status"><select name="active" defaultValue={i.active === false ? "off" : "on"} className={inputCls}><option value="on">Active</option><option value="off">Hidden from lists</option></select></Field>}
        <Field label="Note" className="sm:col-span-2"><input name="note" defaultValue={i?.note ?? ""} className={inputCls} /></Field>
      </Card>
      <Btn type="submit" className="min-h-[52px] text-[16px]">Save item</Btn>
    </form>
  );
}
