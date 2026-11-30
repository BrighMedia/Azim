import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@supabase/ssr";
import { sql } from "./db";

export type Session = { id: string; name: string; email: string; role: "owner" | "billing" };

export const authDisabled = () => process.env.AUTH_DISABLED === "1" && process.env.NODE_ENV !== "production";

/** The signed-in staff member, or null. Signing in to Supabase alone is not enough: the user must be in the staff table. */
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
    // Only the address in OWNER_EMAIL may become the first owner. Everyone else must be added
    // from Settings by an owner, so a stranger who signs up can never get in.
    const ownerEmail = (process.env.OWNER_EMAIL ?? "").trim().toLowerCase();
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from staff`;
    if (n !== 0 || !ownerEmail || (u.email ?? "").toLowerCase() !== ownerEmail) return null;
    const name = (u.user_metadata?.name as string) || (u.email ?? "Owner").split("@")[0];
    [row] = await sql<{ name: string; role: "owner" | "billing"; active: boolean }[]>`
      insert into staff (user_id, name, role) values (${u.id}, ${name}, 'owner') returning name, role, active`;
  }
  if (!row.active) return null;
  return { id: u.id, name: row.name, email: u.email ?? "", role: row.role };
}

/** True when someone is signed in to Supabase, whether or not they are approved staff. */
async function hasSupabaseUser(): Promise<boolean> {
  if (authDisabled()) return false;
  const jar = await cookies();
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: { getAll: () => jar.getAll(), setAll: () => {} },
  });
  const { data } = await supabase.auth.getUser();
  return !!data.user;
}

export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect((await hasSupabaseUser()) ? "/login?denied=1" : "/login");
  return s;
}

/** Owner-only pages (reports, purchases, expenses, settings). */
export async function requireOwner(): Promise<Session> {
  const s = await requireSession();
  if (s.role !== "owner") redirect("/?denied=1");
  return s;
}
