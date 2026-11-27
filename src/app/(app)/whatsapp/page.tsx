import { requireOwner } from "@/lib/auth";
import { sql } from "@/lib/db";
import { buildDailyReport } from "@/lib/dailyReport";
import { saveWhatsApp } from "@/app/actions/settings";
import { todayIST } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import CopyButton from "@/components/CopyButton";
import { Btn, Card, CardTitle, Field, inputCls, Notice, PageHeader } from "@/components/ui";

export default async function WhatsAppPage({ searchParams }: { searchParams: Promise<{ date?: string; saved?: string }> }) {
  await requireOwner();
  const sp = await searchParams;
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : todayIST();
  const rep = await buildDailyReport(date);
  const [cfg] = await sql<{ value: { recipients: string[]; time: string } }[]>`select value from app_settings where key='whatsapp'`;
  const recipients = cfg?.value.recipients ?? [];
  const hasToken = !!process.env.REPORT_TOKEN;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Daily WhatsApp report" sub="Sales, money in, purchases, expenses, dues and stock alerts in one message." />
      {sp.saved ? <Notice tone="ok">Saved.</Notice> : null}
      <div className="flex flex-wrap items-start gap-5">
        <Card className="min-w-0 flex-[1_1_380px]">
          <CardTitle>Message preview</CardTitle>
          <form action="/whatsapp" className="mb-4 flex items-end gap-3"><Field label="Day" className="w-[180px]"><input type="date" name="date" defaultValue={date} max={todayIST()} className={inputCls} /></Field><Btn type="submit" variant="outline">Show</Btn></form>
          <div className="rounded-2xl bg-[#ECE7DB] p-4">
            <div className="max-w-[360px] whitespace-pre-wrap rounded-[4px_16px_16px_16px] bg-white px-4 py-3 text-[14px] shadow-[0_1px_2px_rgba(27,26,23,0.12)]">{rep.text.replace(/\*/g, "")}</div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <CopyButton text={rep.text} />
            {recipients.map((r) => (
              <a key={r} href={waLink(r, rep.text)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-xl bg-brand px-4 font-semibold text-white no-underline">Open in WhatsApp for {r.slice(0, 5)}xxxxx</a>
            ))}
          </div>
        </Card>
        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-4">
          <Card>
            <CardTitle>Who gets it</CardTitle>
            <form action={saveWhatsApp} className="flex flex-col gap-3.5">
              <Field label="Phone numbers (10 digits each, separated by commas)"><textarea name="recipients" rows={2} defaultValue={recipients.join(", ")} className={`${inputCls} h-auto py-2`} /></Field>
              <Field label="Send time" className="w-[160px]"><input type="time" name="time" defaultValue={cfg?.value.time ?? "21:00"} className={inputCls} /></Field>
              <div><Btn type="submit">Save</Btn></div>
            </form>
          </Card>
          <Card>
            <CardTitle>Send it automatically every night</CardTitle>
            <ol className="m-0 flex list-decimal flex-col gap-2 pl-5 text-[14px] text-[#4F4B43]">
              <li>Set <code>REPORT_TOKEN</code> in the app settings on Vercel to a long random secret.</li>
              <li>In n8n, add a Schedule trigger at the send time and an HTTP Request node: <code>GET /api/daily-report?token=SECRET</code>.</li>
              <li>Add a WhatsApp node (WhatsApp Cloud API or your existing provider) and send <code>{"{{$json.text}}"}</code> to each number above.</li>
            </ol>
            <div className="mt-3"><Notice tone={hasToken ? "ok" : "warn"}>{hasToken ? "REPORT_TOKEN is set on this server." : "REPORT_TOKEN is not set yet, so the endpoint is switched off."}</Notice></div>
            <p className="mt-3 text-[13px] text-muted">Until that is set up, the Open in WhatsApp buttons above send the same message in two taps.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
