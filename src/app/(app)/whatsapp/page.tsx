import { requireOwner } from "@/lib/auth";
import { sql } from "@/lib/db";
import { buildDailyReport } from "@/lib/dailyReport";
import { saveWhatsApp } from "@/app/actions/settings";
import { todayIST } from "@/lib/format";
import CopyButton from "@/components/CopyButton";
import ShareToNumber from "@/components/ShareToNumber";
import { Btn, Card, CardTitle, Field, inputCls, Notice, PageHeader } from "@/components/ui";

export default async function WhatsAppPage({ searchParams }: { searchParams: Promise<{ date?: string; saved?: string }> }) {
  await requireOwner();
  const sp = await searchParams;
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : todayIST();
  const [rep, [cfg]] = await Promise.all([
    buildDailyReport(date),
    sql<{ value: { recipients: string[]; time: string } }[]>`select value from app_settings where key='whatsapp'`,
  ]);
  const recipients = cfg?.value.recipients ?? [];
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Day summary on WhatsApp" sub="Sales, money in, purchases, expenses, dues and alerts in one message. Tap a number and WhatsApp opens with it ready to send." />
      {sp.saved ? <Notice tone="ok">Numbers saved.</Notice> : null}
      <div className="flex flex-wrap items-start gap-5">
        <Card className="min-w-0 flex-[1_1_380px]">
          <CardTitle>Message</CardTitle>
          <form action="/whatsapp" className="mb-4 flex items-end gap-3"><Field label="Day" className="w-[180px]"><input type="date" name="date" defaultValue={date} max={todayIST()} className={inputCls} /></Field><Btn type="submit" variant="outline">Show</Btn></form>
          <div className="rounded-2xl bg-[#E9EEF5] p-4">
            <div className="max-w-[380px] whitespace-pre-wrap rounded-[4px_16px_16px_16px] bg-white px-4 py-3 text-[14px] shadow-[0_1px_2px_rgba(15,23,42,0.12)]">{rep.text.replace(/\*/g, "")}</div>
          </div>
          <div className="mt-4"><CopyButton text={rep.text} /></div>
        </Card>
        <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-4">
          <Card>
            <CardTitle>Send to</CardTitle>
            <ShareToNumber text={rep.text} saved={recipients} />
          </Card>
          <Card>
            <CardTitle>Saved numbers</CardTitle>
            <form action={saveWhatsApp} className="flex flex-col gap-3.5">
              <Field label="Phone numbers (10 digits each, separated by commas)"><textarea name="recipients" rows={2} defaultValue={recipients.join(", ")} className={`${inputCls} h-auto py-2`} /></Field>
              <input type="hidden" name="time" value={cfg?.value.time ?? "21:00"} />
              <div><Btn type="submit">Save numbers</Btn></div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
