"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, sql } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { r2 } from "@/lib/format";

const n = (v: FormDataEntryValue | null) => r2(Number(String(v ?? "0").replace(/,/g, "")) || 0);

export async function saveDayClose(fd: FormData) {
  const s = await requireOwner();
  const date = String(fd.get("date"));
  await sql`insert into day_closes (close_date, expected_cash, counted_cash, expected_upi, counted_upi, note, closed_by)
    values (${date}, ${n(fd.get("expected_cash"))}, ${n(fd.get("counted_cash"))}, ${n(fd.get("expected_upi"))}, ${n(fd.get("counted_upi"))}, ${String(fd.get("note") || "") || null}, ${s.name})
    on conflict (close_date) do update set expected_cash=excluded.expected_cash, counted_cash=excluded.counted_cash,
      expected_upi=excluded.expected_upi, counted_upi=excluded.counted_upi, note=excluded.note, closed_by=excluded.closed_by, closed_at=now()`;
  await audit(s.name, "day_close", "day", date);
  revalidatePath("/day-close");
  redirect(`/day-close?date=${date}&saved=1`);
}
