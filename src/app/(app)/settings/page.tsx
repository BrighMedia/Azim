import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { sql } from "@/lib/db";
import { backupNow, createStaff, saveShop, setStaffActive } from "@/app/actions/settings";
import { loadShop } from "@/lib/billdata";
import { Btn, Card, CardTitle, Chip, Field, inputCls, Notice, PageHeader } from "@/components/ui";

export default async function Settings({ searchParams }: { searchParams: Promise<{ saved?: string; staff?: string; error?: string }> }) {
  const me = await requireOwner();
  const sp = await searchParams;
  const shop = await loadShop();
  const staff = await sql<{ user_id: string; name: string; role: string; active: boolean }[]>`select user_id, name, role, active from staff order by created_at`;
  const backups = await sql<{ id: number; at: string; kind: string; bytes: number }[]>`
    select id, to_char(created_at at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH24:MI') at, kind, bytes from backups order by created_at desc limit 30`;
  const log = await sql<{ at: string; actor: string; action: string; entity: string; entity_id: string }[]>`
    select to_char(at at time zone 'Asia/Kolkata', 'DD Mon HH24:MI') at, actor, action, entity, entity_id from audit_log order by id desc limit 25`;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Settings" actions={<Link href="/settings/printers" className="font-semibold">Printer setup</Link>} />
      {sp.saved ? <Notice tone="ok">Shop details saved.</Notice> : null}
      {sp.staff ? <Notice tone="ok">Staff login created.</Notice> : null}
      {sp.error === "nokey" ? <Notice tone="warn">Add SUPABASE_SERVICE_ROLE_KEY on the server to create logins from here.</Notice> : null}
      {sp.error === "staff" ? <Notice tone="danger">Could not create that login. Use a valid email and a password of at least 8 characters.</Notice> : null}
      <div className="flex flex-wrap items-start gap-5">
        <Card className="min-w-0 flex-[1_1_420px]">
          <CardTitle>Shop details (printed on bills)</CardTitle>
          <form action={saveShop} className="flex flex-col gap-3.5">
            <Field label="Shop name"><input name="name" defaultValue={shop.name} className={inputCls} /></Field>
            <Field label="Tagline"><input name="tagline" defaultValue={shop.tagline ?? ""} className={inputCls} /></Field>
            <Field label="Address"><input name="address" defaultValue={shop.address ?? ""} className={inputCls} /></Field>
            <Field label="Phone"><input name="phone" defaultValue={shop.phone ?? ""} className={inputCls} /></Field>
            <Field label="Footer line"><input name="footer" defaultValue={shop.footer ?? ""} className={inputCls} /></Field>
            <div><Btn type="submit">Save</Btn></div>
          </form>
        </Card>
        <Card className="min-w-0 flex-[1_1_420px]">
          <CardTitle>Staff logins</CardTitle>
          {staff.map((s) => (
            <div key={s.user_id} className="flex items-center justify-between gap-3 border-t border-[#F1F4F9] py-2.5">
              <div><span className="font-semibold">{s.name}</span> <Chip tone={s.role === "owner" ? "ok" : "neutral"}>{s.role === "owner" ? "Owner" : "Billing"}</Chip> {!s.active ? <Chip tone="due">Off</Chip> : null}</div>
              {s.user_id !== me.id ? <form action={setStaffActive}><input type="hidden" name="user_id" value={s.user_id} /><input type="hidden" name="active" value={s.active ? "0" : "1"} /><Btn type="submit" variant="ghost" className="min-h-9">{s.active ? "Turn off" : "Turn on"}</Btn></form> : null}
            </div>
          ))}
          <form action={createStaff} className="mt-4 flex flex-col gap-3 border-t border-[#EEF2F7] pt-4">
            <div className="text-[13px] font-semibold text-muted">Add a login</div>
            <Field label="Name"><input name="name" className={inputCls} /></Field>
            <Field label="Email"><input name="email" type="email" required className={inputCls} /></Field>
            <Field label="Password (8 or more characters)"><input name="password" type="password" required minLength={8} className={inputCls} autoComplete="new-password" /></Field>
            <Field label="Access"><select name="role" className={inputCls}><option value="billing">Billing: sales, payments, parties, items</option><option value="owner">Owner: everything</option></select></Field>
            <div><Btn type="submit" variant="outline">Create login</Btn></div>
          </form>
        </Card>
      </div>
      <Card>
        <CardTitle>Backup</CardTitle>
        <p className="mb-3 text-[#475569]">A full copy of everything is saved automatically every night at about 9 pm (the newest 30 are kept). Download one now and then and keep it on your computer or Google Drive as well.</p>
        <div className="mb-4 flex flex-wrap gap-2.5">
          <a href="/api/backup" className="inline-flex min-h-11 items-center rounded-xl bg-brand px-5 font-semibold text-white no-underline">Download a backup now</a>
          <form action={backupNow}><button className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-brand bg-white px-5 font-semibold text-brand">Save a backup now</button></form>
        </div>
        {backups.length ? (
          <div className="overflow-hidden rounded-xl border border-line">
            {backups.map((b) => (
              <div key={b.id} className="flex min-h-12 items-center justify-between gap-3 border-b border-[#F1F4F9] px-4 last:border-0">
                <span><b className="font-semibold">{b.at}</b> <span className="text-[13px] text-muted">· {b.kind === "auto" ? "nightly" : "saved by hand"} · {(b.bytes / 1024).toFixed(0)} KB</span></span>
                <a href={`/api/backup/${b.id}`} className="text-[14px] font-semibold">Download</a>
              </div>
            ))}
          </div>
        ) : <p className="text-[13px] text-muted">No automatic backup yet. The first one runs tonight.</p>}
      </Card>
      <Card>
        <CardTitle>Recent activity</CardTitle>
        {log.map((l, i) => <div key={i} className="flex flex-wrap gap-x-3 border-t border-[#F1F4F9] py-1.5 text-[13px]"><span className="w-28 text-muted">{l.at}</span><span className="w-24 font-semibold">{l.actor}</span><span>{l.action} {l.entity} {l.entity_id}</span></div>)}
        {log.length === 0 ? <div className="text-muted">Nothing yet.</div> : null}
      </Card>
    </div>
  );
}
