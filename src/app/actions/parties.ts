"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, sql } from "@/lib/db";
import { requireSession } from "@/lib/auth";

const txt = (v: FormDataEntryValue | null) => (String(v ?? "").trim() || null);
const phoneOf = (v: FormDataEntryValue | null) => {
  const d = String(v ?? "").replace(/\D/g, "");
  return d.length >= 10 ? d.slice(-10) : d || null;
};

export async function saveParty(fd: FormData) {
  const s = await requireSession();
  const id = Number(fd.get("id")) || 0;
  const name = txt(fd.get("name"));
  if (!name) redirect(id ? `/parties/${id}/edit?error=1` : "/parties/new?error=1");
  const cl = Number(fd.get("credit_limit")) || null;
  const vals = { name, phone: phoneOf(fd.get("phone")), address: txt(fd.get("address")), shipping_address: txt(fd.get("shipping_address")),
    gstin: txt(fd.get("gstin")), state: txt(fd.get("state")), group_name: txt(fd.get("group_name")), credit_limit: cl, note: txt(fd.get("note")), active: fd.get("active") !== "off" };
  let pid = id;
  if (id) await sql`update parties set ${sql(vals)} where id=${id}`;
  else [{ id: pid }] = await sql<{ id: number }[]>`insert into parties ${sql(vals)} returning id`;
  await audit(s.name, id ? "update" : "create", "party", pid);
  revalidatePath("/", "layout");
  redirect(`/parties/${pid}`);
}

export async function setPhone(fd: FormData) {
  const s = await requireSession();
  const id = Number(fd.get("id"));
  const phone = phoneOf(fd.get("phone"));
  if (id && phone && phone.length === 10) {
    await sql`update parties set phone=${phone} where id=${id}`;
    await audit(s.name, "set_phone", "party", id);
  }
  revalidatePath("/reminders");
}

export async function logReminder(partyId: number, amount: number) {
  const s = await requireSession();
  await sql`insert into reminders (party_id, amount, sent_by) values (${partyId}, ${amount}, ${s.name})`;
  revalidatePath("/reminders");
}
