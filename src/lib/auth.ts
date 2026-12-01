import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@supabase/ssr";
import { sql } from "./db";
import { PUBLIC_JWKS } from "./jwks";

export type Session = { id: string; name: string; email: string; role: "owner" | "billing" };

export const authDisabled = () => process.env.AUTH_DISABLED === "1" && process.env.NODE_ENV !== "production";

type Claims = { sub?: string; email?: string; user_metadata?: { name?: string } };
type StaffRow = { name: string; role: "owner" | "billing"; active: boolean };

/**
 * Who is signed in, read from the login token itself. The token is signed, so it is checked on
 * this server with no trip to Supabase. cache() makes the check run once per page, not once per component.
 */
const readClaims = cache(async (): Promise<Claims | null> => {
  const jar = await cookies();
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: { getAll: () => jar.getAll(), setAll: () => {} },
  });
  const { data } = await supabase.auth.getClaims(undefined, { jwks: PUBLIC_JWKS });
  return (data?.claims as Claims | undefined) ?? null;
});

// Approved staff are remembered for a minute per server, so most pages skip this lookup.
// (Only approvals are remembered: a new approval works at once, a switch-off within a minute.)
const staffCache = new Map<string, { row: StaffRow; at: number }>();
const STAFF_TTL_MS = 60_000;

async function staffFor(id: string): Promise<StaffRow | null> {
  const hit = staffCache.get(id);
  if (hit && Date.now() - hit.at < STAFF_TTL_MS) return hit.row;
  const [row] = await sql<StaffRow[]>`select name, role, active from staff where user_id = ${id}`;
  if (row) staffCache.set(id, { row, at: Date.now() });
  return row ?? null;
}
export function forgetStaff(id: string) {
  staffCache.delete(id);
}

/** The signed-in staff member, or null. Signing in to Supabase alone is not enough: the user must be in the staff table. */
export const getSession = cache(async (): Promise<Session | null> => {
  if (authDisabled()) return { id: "dev", name: "Dev owner", email: "dev@local", role: "owner" };
  const c = await readClaims();
  if (!c?.sub) return null;
  let row = await staffFor(c.sub);
  if (!row) {
    // Only the address in OWNER_EMAIL may become the first owner. Everyone else must be added
    // from Settings by an owner, so a stranger who signs up can never get in.
    const ownerEmail = (process.env.OWNER_EMAIL ?? "").trim().toLowerCase();
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from staff`;
    if (n !== 0 || !ownerEmail || (c.email ?? "").toLowerCase() !== ownerEmail) return null;
    const name = c.user_metadata?.name || (c.email ?? "Owner").split("@")[0];
    [row] = await sql<StaffRow[]>`insert into staff (user_id, name, role) values (${c.sub}, ${name}, 'owner') returning name, role, active`;
  }
  if (!row.active) return null;
  return { id: c.sub, name: row.name, email: c.email ?? "", role: row.role };
});

export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect((await readClaims()) ? "/login?denied=1" : "/login");
  return s;
}

/** Owner-only pages (reports, purchases, expenses, settings). */
export async function requireOwner(): Promise<Session> {
  const s = await requireSession();
  if (s.role !== "owner") redirect("/?denied=1");
  return s;
}
