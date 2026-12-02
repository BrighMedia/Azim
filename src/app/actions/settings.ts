"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { audit, sql } from "@/lib/db";
import { forgetStaff, requireOwner } from "@/lib/auth";
import { forgetShop } from "@/lib/shop";

const t = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function saveShop(fd: FormData) {
  const s = await requireOwner();
  const value = { name: t(fd, "name") || "S.S Tradings", tagline: t(fd, "tagline"), phone: t(fd, "phone"), address: t(fd, "address"), footer: t(fd, "footer") || "Thank you. Visit again." };
  await sql`insert into app_settings (key, value) values ('shop', ${sql.json(value)}) on conflict (key) do update set value=excluded.value, updated_at=now()`;
  forgetShop();
  await audit(s.name, "update", "settings", "shop");
  revalidatePath("/", "layout");
  redirect("/settings?saved=1");
}

export async function saveWhatsApp(fd: FormData) {
  const s = await requireOwner();
  const recipients = t(fd, "recipients").split(/[\s,;]+/).map((x) => x.replace(/\D/g, "").slice(-10)).filter((x) => x.length === 10);
  await sql`insert into app_settings (key, value) values ('whatsapp', ${sql.json({ recipients, time: t(fd, "time") || "21:00" })})
            on conflict (key) do update set value=excluded.value, updated_at=now()`;
  await audit(s.name, "update", "settings", "whatsapp");
  revalidatePath("/whatsapp");
  redirect("/whatsapp?saved=1");
}

export async function createStaff(fd: FormData) {
  const s = await requireOwner();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) redirect("/settings?error=nokey");
  const email = t(fd, "email");
  const password = t(fd, "password");
  const name = t(fd, "name") || email.split("@")[0];
  const role = fd.get("role") === "owner" ? "owner" : "billing";
  if (!email || password.length < 8) redirect("/settings?error=staff");
  const admin = createClient(url!, key!, { auth: { persistSession: false } });
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } });
  if (error || !data.user) redirect("/settings?error=staff");
  await sql`insert into staff (user_id, name, role) values (${data.user!.id}, ${name}, ${role}) on conflict (user_id) do update set name=excluded.name, role=excluded.role, active=true`;
  await audit(s.name, "create", "staff", email, { role });
  revalidatePath("/settings");
  redirect("/settings?staff=1");
}

export async function setStaffActive(fd: FormData) {
  const s = await requireOwner();
  const id = String(fd.get("user_id"));
  const active = fd.get("active") === "1";
  await sql`update staff set active=${active} where user_id=${id} and user_id <> ${s.id}`;
  forgetStaff(id);
  await audit(s.name, active ? "activate" : "deactivate", "staff", id);
  revalidatePath("/settings");
}

/** Save a backup into the database right now (same as the nightly one). */
export async function backupNow() {
  const s = await requireOwner();
  const { storeBackup } = await import("@/lib/backup");
  const b = await storeBackup("manual");
  await audit(s.name, "backup", "system", b.id, { bytes: b.bytes });
  revalidatePath("/settings");
}
