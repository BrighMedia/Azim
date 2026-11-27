import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@supabase/ssr";
import { sql } from "./db";

export type Session = { id: string; name: string; email: string; role: "owner" | "billing" };

export const authDisabled = () => process.env.AUTH_DISABLED === "1" && process.env.NODE_ENV !== "production";

/** The signed-in user, or null. The first person to sign in becomes the owner. */
export async function getSession(): Promise<Session | null> {
  if (authDisabled()) return { id: "dev", name: "Dev owner", email: "dev@local", role: "owner" };
  const jar = await cookies();
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: { getAll: () => jar.getAll(), setAll: () => {} },
  });
  const { data } = await supabase.auth.getUser();
  const u = data.user;
  if (!u) return null;
  let [row] = await sql<{ name: string; role: "owner" | "billing"; active: boolean }[]>`
    select name, role, active from staff where user_id = ${u.id}`;
  if (!row) {
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from staff`;
    const name = (u.user_metadata?.name as string) || (u.email ?? "Owner").split("@")[0];
    const role = n === 0 ? "owner" : "billing";
    [row] = await sql<{ name: string; role: "owner" | "billing"; active: boolean }[]>`
      insert into staff (user_id, name, role) values (${u.id}, ${name}, ${role}) returning name, role, active`;
  }
  if (!row.active) return null;
  return { id: u.id, name: row.name, email: u.email ?? "", role: row.role };
}

export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

/** Owner-only pages (reports, purchases, expenses, settings). */
export async function requireOwner(): Promise<Session> {
  const s = await requireSession();
  if (s.role !== "owner") redirect("/?denied=1");
  return s;
}
