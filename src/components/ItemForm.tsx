import { saveItem } from "@/app/actions/items";
import { Btn, Card, Field, inputCls } from "./ui";

export type ItemRow = { id?: number; name?: string; code?: string | null; unit?: string; alt_unit?: string | null; alt_factor?: number | null; sale_price?: number; purchase_price?: number; min_stock?: number; item_type?: string; active?: boolean; note?: string | null };
const UNITS = ["Kg", "Bag", "Box", "Pcs", "Btl", "Ltr", "Qtl", "Ton", "Pac", "Nos"];

export default function ItemForm({ i }: { i?: ItemRow }) {
  return (
    <form action={saveItem} className="flex max-w-[720px] flex-col gap-4">
      {i?.id ? <input type="hidden" name="id" value={i.id} /> : null}
      <Card className="grid gap-4 sm:grid-cols-2">
        <Field label="Item name" className="sm:col-span-2"><input name="name" required autoFocus defaultValue={i?.name ?? ""} className={`${inputCls} h-12 text-[16px] font-semibold`} /></Field>
        <Field label="Stock is counted in"><select name="unit" defaultValue={i?.unit ?? "Kg"} className={inputCls}>{[...new Set([i?.unit, ...UNITS].filter(Boolean) as string[])].map((u) => <option key={u}>{u}</option>)}</select></Field>
        <Field label="Type"><select name="item_type" defaultValue={i?.item_type ?? "product"} className={inputCls}><option value="product">Goods (tracked in stock)</option><option value="service">Service</option></select></Field>
        <Field label="Sale rate"><input name="sale_price" inputMode="decimal" defaultValue={i?.sale_price ?? ""} className={`${inputCls} text-right`} /></Field>
        <Field label="Purchase rate"><input name="purchase_price" inputMode="decimal" defaultValue={i?.purchase_price ?? ""} className={`${inputCls} text-right`} /></Field>
        <Field label="Minimum stock (for alerts)"><input name="min_stock" inputMode="decimal" defaultValue={i?.min_stock ?? ""} className={`${inputCls} text-right`} /></Field>
        <Field label="Item code"><input name="code" defaultValue={i?.code ?? ""} className={inputCls} /></Field>
        {!i?.id ? <Field label="Opening stock today"><input name="opening" inputMode="decimal" className={`${inputCls} text-right`} /></Field> : <Field label="Status"><select name="active" defaultValue={i.active === false ? "off" : "on"} className={inputCls}><option value="on">Active</option><option value="off">Hidden from lists</option></select></Field>}
        <Field label="Note" className="sm:col-span-2"><input name="note" defaultValue={i?.note ?? ""} className={inputCls} /></Field>
      </Card>
      <Card className="grid gap-4 sm:grid-cols-[1fr_1fr_1fr]">
        <div className="sm:col-span-3"><h2 className="text-[16px] font-bold">Second unit (optional)</h2><p className="mt-0.5 text-[13px] text-muted">Bill in either unit, e.g. stock in Bag and sell loose by the Kg. Stock always stays in the first unit.</p></div>
        <Field label="Second unit"><select name="alt_unit" defaultValue={i?.alt_unit ?? ""} className={inputCls}><option value="">None</option>{UNITS.map((u) => <option key={u}>{u}</option>)}</select></Field>
        <Field label="Which is bigger?"><select name="conv_dir" defaultValue={i?.alt_factor && i.alt_factor > 1 ? "alt_has" : "unit_has"} className={inputCls}>
          <option value="unit_has">1 stock unit holds N second units</option><option value="alt_has">1 second unit holds N stock units</option></select></Field>
        <Field label="N (how many)"><input name="conv_n" inputMode="decimal" defaultValue={i?.alt_factor ? String(Math.round((i.alt_factor > 1 ? i.alt_factor : 1 / i.alt_factor) * 1000) / 1000) : ""} placeholder="e.g. 26" className={`${inputCls} text-right`} /></Field>
        <p className="text-[12px] text-muted sm:col-span-3">Example: rice counted in Bag, sold loose in Kg, 26 kg per bag: second unit Kg, "1 stock unit holds N second units", N = 26.</p>
      </Card>
      <Btn type="submit" className="min-h-[52px] text-[16px]">Save item</Btn>
    </form>
  );
}
