"use server";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { addDays, todayIST } from "@/lib/format";

const KEYS = ["purchase", "negstock", "phones", "expense", "dues", "costs"];

/** Hide one Home warning for two weeks, or for good (days = 0). Per person, on every device. */
export async function hideAlert(fd: FormData) {
  const s = await requireSession();
  const key = String(fd.get("key"));
  if (!KEYS.includes(key)) return;
  const days = Number(fd.get("days")) || 0;
  const until = days > 0 ? addDays(todayIST(), days) : "9999-12-31";
  await sql`insert into alert_prefs (user_id, key, hidden_until) values (${s.id}, ${key}, ${until})
            on conflict (user_id, key) do update set hidden_until = excluded.hidden_until`;
  revalidatePath("/");
}

export async function showAllAlerts() {
  const s = await requireSession();
  await sql`delete from alert_prefs where user_id = ${s.id}`;
  revalidatePath("/");
}
