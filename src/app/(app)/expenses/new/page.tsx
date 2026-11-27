import { requireOwner } from "@/lib/auth";
import { sql } from "@/lib/db";
import { todayIST } from "@/lib/format";
import { saveExpense } from "@/app/actions/money";
import { Btn, Card, Field, inputCls, Notice, PageHeader } from "@/components/ui";

export default async function NewExpense({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireOwner();
  const sp = await searchParams;
  const cats = await sql<{ id: number; name: string }[]>`select id, name from expense_categories order by name`;
  return (
    <>
      <PageHeader title="Add expense" sub="Rent, salary, petrol, transport, tea and so on." />
      {sp.error ? <div className="mb-4 max-w-[560px]"><Notice tone="danger">Enter an amount.</Notice></div> : null}
      <form action={saveExpense} className="flex max-w-[560px] flex-col gap-4">
        <Card className="flex flex-col gap-4">
          <Field label="Category"><select name="category_id" className={`${inputCls} h-12`}><option value="">Choose a category</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="Or add a new category"><input name="new_category" className={inputCls} placeholder="Leave empty to use the one above" /></Field>
          <div className="flex flex-wrap gap-3.5">
            <Field label="Amount" className="w-[200px]"><input name="amount" required inputMode="decimal" autoFocus className={`${inputCls} h-12 text-right text-[18px] font-bold`} /></Field>
            <Field label="Date" className="w-[170px]"><input name="date" type="date" defaultValue={todayIST()} className={`${inputCls} h-12`} /></Field>
            <Field label="Paid by" className="w-[140px]"><select name="mode" className={`${inputCls} h-12`}><option value="cash">Cash</option><option value="upi">UPI</option><option value="cheque">Cheque</option></select></Field>
          </div>
          <Field label="Note"><input name="note" className={inputCls} /></Field>
        </Card>
        <Btn type="submit" className="min-h-[52px] text-[16px]">Save expense</Btn>
      </form>
    </>
  );
}
